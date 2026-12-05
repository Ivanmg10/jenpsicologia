-- Google Calendar and Notion connectors: the connector tables of supabase/README.md and the queue that keeps the
-- providers in step with the panel. Functions: supabase/functions/README.md.
--
-- Tokens stay server-side (connector_tokens has no client access). Triggers on patients, sessions and settings mark
-- each changed record in sync_queue for every connected provider; a statement trigger then wakes that provider's
-- drain function through pg_net, which sends only after the transaction commits. pg_cron wakes the drains once a
-- minute while queued work is due. The cron is what retries after a provider outage (a failed row waits out its
-- backoff in next_at and no write would wake it) and what recovers a wake-up that was lost.
--
-- A queued row means "make the provider match this record as it is now": the drains read the current row, so op is a
-- hint and the changes of one record coalesce into one waiting row. Writes made by the connectors themselves (the
-- Notion import) set eden.connector_write so they never queue a write-back to where they came from.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create table public.connector_tokens (
  owner uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'notion')),
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  -- What the panel shows for the connection: her Google address or her Notion workspace.
  account text,
  -- Notion: the two data sources, the column mapping she confirmed and her time zone. Google keeps its choices in settings.
  config jsonb not null default '{}'::jsonb,
  -- Set when the provider refused the stored grant: nothing drains until she connects again.
  broken_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner, provider)
);

create table public.external_links (
  owner uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'notion')),
  entity text not null check (entity in ('patient', 'session')),
  entity_id text not null,
  external_id text not null,
  -- Google: the calendar holding the event and a hash of what was written; Notion: a hash per property written.
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner, provider, entity, entity_id),
  unique (owner, provider, entity, external_id)
);

create table public.sync_queue (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'notion')),
  entity text not null check (entity in ('patient', 'session')),
  entity_id text not null,
  op text not null check (op in ('upsert', 'delete')),
  attempts integer not null default 0,
  -- Provider status and error code only, never a message that could quote patient data.
  last_error text,
  created_at timestamptz not null default now(),
  -- Not before: the backoff after a failure, or a provider's Retry-After.
  next_at timestamptz not null default now(),
  -- A drain holds the row; after the lease (5 minutes, beyond the 150 s an Edge Function may run) another may take it.
  claimed_at timestamptz,
  done_at timestamptz
);
-- One waiting row per record and provider: a new change of a waiting record coalesces into it.
create unique index sync_queue_waiting on public.sync_queue (owner, provider, entity, entity_id) where done_at is null and claimed_at is null;
create index sync_queue_open on public.sync_queue (provider, next_at) where done_at is null;

-- Calendar events she marked as not being a session, so the Hoy inbox stops offering them.
create table public.calendar_hidden (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id text not null,
  hidden_at timestamptz not null default now(),
  primary key (owner, event_id)
);

-- OAuth consents in progress: the nonce of each state a connect function signed, taken back once by its callback, so a
-- consent link connects one account only once (supabase/functions/_shared/state.ts).
create table public.oauth_states (
  nonce text primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'notion')),
  expires_at timestamptz not null
);

alter table public.connector_tokens enable row level security;
alter table public.oauth_states enable row level security;
alter table public.external_links enable row level security;
alter table public.sync_queue enable row level security;
alter table public.calendar_hidden enable row level security;

revoke all on public.connector_tokens, public.oauth_states, public.external_links, public.sync_queue, public.calendar_hidden from anon, authenticated;
grant select on public.external_links, public.sync_queue to authenticated;
grant select, insert, delete on public.calendar_hidden to authenticated;
create policy own_links on public.external_links for select to authenticated using (owner = (select auth.uid()));
create policy own_queue on public.sync_queue for select to authenticated using (owner = (select auth.uid()));
create policy own_hidden on public.calendar_hidden for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- Queue -----------------------------------------------------------------------------------------------------------

-- The lock serialises a record's enqueue with a drain finishing it, so a released row never meets a new waiting one.
create function public.connectors_record_lock(p_owner uuid, p_provider text, p_entity text, p_entity_id text)
returns void language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(concat_ws('/', 'eden.sync', p_owner, p_provider, p_entity, p_entity_id), 0));
$$;

create function public.connectors_enqueue(p_owner uuid, p_provider text, p_entity text, p_entity_id text, p_op text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.connectors_record_lock(p_owner, p_provider, p_entity, p_entity_id);
  insert into public.sync_queue (owner, provider, entity, entity_id, op)
  values (p_owner, p_provider, p_entity, p_entity_id, p_op)
  on conflict (owner, provider, entity, entity_id) where done_at is null and claimed_at is null
  do update set op = excluded.op, next_at = now();
  perform set_config('eden.wake_' || p_provider, 'on', true);
end $$;

-- Rows a drain may take now: due, not held by a live drain, the connection usable (Notion also needs her mapping), and
-- no older open row of the same record, so one record's changes reach the provider in order.
create function public.connectors_due(p_provider text)
returns setof public.sync_queue language sql stable security definer set search_path = '' as $$
  select w.*
  from public.sync_queue w
  join public.connector_tokens t on t.owner = w.owner and t.provider = w.provider
  where w.provider = p_provider
    and w.done_at is null
    and w.next_at <= now()
    and (w.claimed_at is null or w.claimed_at < now() - interval '5 minutes')
    and t.broken_at is null
    and (w.provider <> 'notion' or t.config ? 'mapping')
    and not exists (
      select 1 from public.sync_queue o
      where o.owner = w.owner and o.provider = w.provider and o.entity = w.entity and o.entity_id = w.entity_id
        and o.done_at is null and o.id < w.id
    )
  order by w.id
$$;

create function public.connectors_claim(p_provider text, p_limit integer)
returns setof public.sync_queue language plpgsql security definer set search_path = '' as $$
begin
  -- One claim at a time per provider, so two drains never take the same row.
  perform pg_advisory_xact_lock(hashtextextended('eden.claim/' || p_provider, 0));
  return query
    update public.sync_queue q set claimed_at = now()
    where q.id in (select d.id from public.connectors_due(p_provider) d limit p_limit)
    returning q.*;
end $$;

-- done: synced. retry: failed, try again at p_next_at with one more attempt. held: the connection is unusable; wait,
-- without counting an attempt, until she connects again.
create function public.connectors_finish(p_id bigint, p_outcome text, p_error text, p_next_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.sync_queue;
begin
  if p_outcome not in ('done', 'retry', 'held') then
    raise exception 'unknown outcome %', p_outcome;
  end if;
  select * into v from public.sync_queue where id = p_id;
  if not found or v.done_at is not null then
    return;
  end if;
  perform public.connectors_record_lock(v.owner, v.provider, v.entity, v.entity_id);
  if p_outcome = 'done' or exists (
    select 1 from public.sync_queue n
    where n.owner = v.owner and n.provider = v.provider and n.entity = v.entity and n.entity_id = v.entity_id
      and n.done_at is null and n.id > v.id
  ) then
    -- A newer change of the record is waiting and will sync its current state, which covers this one.
    update public.sync_queue
    set done_at = now(), claimed_at = null, last_error = case when p_outcome = 'done' then null else p_error end
    where id = p_id;
  else
    update public.sync_queue
    set claimed_at = null,
        next_at = coalesce(p_next_at, now()),
        attempts = attempts + case when p_outcome = 'retry' then 1 else 0 end,
        last_error = p_error
    where id = p_id;
  end if;
end $$;

-- Asks the provider's drain function to run. The functions URL and the secret key it accepts come from Vault
-- (supabase/functions/README.md); an environment without them keeps its rows queued.
create function public.connectors_wake(p_provider text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'eden_functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'eden_drain_key';
  if v_url is null or v_key is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || case p_provider when 'google' then '/calendar-drain' else '/notion-drain' end,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key)
  );
end $$;

-- Once a minute (pg_cron): wake each drain that has due work, drop finished rows a month old and consents that expired.
create function public.connectors_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_provider text;
begin
  for v_provider in select distinct d.provider from public.connectors_due('google') d
                    union select distinct d.provider from public.connectors_due('notion') d loop
    perform public.connectors_wake(v_provider);
  end loop;
  delete from public.sync_queue where done_at < now() - interval '30 days';
  delete from public.oauth_states where expires_at < now();
end $$;

select cron.schedule('eden-connectors', '* * * * *', 'select public.connectors_tick()');

-- Triggers ----------------------------------------------------------------------------------------------------------

create function public.connectors_on_session()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v record;
  v_provider text;
begin
  if current_setting('eden.connector_write', true) = 'on' then
    return null;
  end if;
  if tg_op = 'DELETE' then v := old; else v := new; end if;
  if tg_op = 'UPDATE' and new.data is not distinct from old.data and new.date = old.date and new.patient_id = old.patient_id then
    return null;
  end if;
  for v_provider in select t.provider from public.connector_tokens t where t.owner = v.owner loop
    perform public.connectors_enqueue(v.owner, v_provider, 'session', v.id, case when tg_op = 'DELETE' then 'delete' else 'upsert' end);
  end loop;
  return null;
end $$;

create function public.connectors_on_patient()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  if current_setting('eden.connector_write', true) = 'on' then
    return null;
  end if;
  if tg_op = 'DELETE' then v := old; else v := new; end if;
  if tg_op = 'UPDATE' and new.data is not distinct from old.data then
    return null;
  end if;
  if exists (select 1 from public.connector_tokens t where t.owner = v.owner and t.provider = 'notion') then
    perform public.connectors_enqueue(v.owner, 'notion', 'patient', v.id, case when tg_op = 'DELETE' then 'delete' else 'upsert' end);
  end if;
  -- Events carry the patient's name and leave the calendar while she is archived: resync the events her sessions have.
  -- A session without one gets none from a rename or a restore (createOnSave decides that when a session is saved).
  if tg_op = 'UPDATE'
    and (new.data -> 'name' is distinct from old.data -> 'name' or new.data -> 'archived' is distinct from old.data -> 'archived')
    and exists (select 1 from public.connector_tokens t where t.owner = v.owner and t.provider = 'google') then
    perform public.connectors_enqueue(v.owner, 'google', 'session', s.id, 'upsert')
    from public.sessions s
    where s.owner = v.owner and s.patient_id = v.id
      and exists (
        select 1 from public.external_links l
        where l.owner = s.owner and l.provider = 'google' and l.entity = 'session' and l.entity_id = s.id
      );
  end if;
  return null;
end $$;

-- Her calendar choice and the event title setting change every event already written.
create function public.connectors_on_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.data -> 'googleCalendar' is distinct from old.data -> 'googleCalendar'
    and exists (select 1 from public.connector_tokens t where t.owner = new.owner and t.provider = 'google') then
    perform public.connectors_enqueue(new.owner, 'google', 'session', l.entity_id, 'upsert')
    from public.external_links l
    where l.owner = new.owner and l.provider = 'google' and l.entity = 'session';
  end if;
  return null;
end $$;

-- After the statement, wake each provider its rows queued work for (once per statement, not per row).
create function public.connectors_wake_queued()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('eden.wake_google', true) = 'on' then
    perform set_config('eden.wake_google', '', true);
    perform public.connectors_wake('google');
  end if;
  if current_setting('eden.wake_notion', true) = 'on' then
    perform set_config('eden.wake_notion', '', true);
    perform public.connectors_wake('notion');
  end if;
  return null;
end $$;

create trigger connectors_queue after insert or update or delete on public.sessions
  for each row execute function public.connectors_on_session();
create trigger connectors_queue after insert or update or delete on public.patients
  for each row execute function public.connectors_on_patient();
create trigger connectors_queue after update on public.settings
  for each row execute function public.connectors_on_settings();
create trigger connectors_wake after insert or update or delete on public.sessions
  for each statement execute function public.connectors_wake_queued();
create trigger connectors_wake after insert or update or delete on public.patients
  for each statement execute function public.connectors_wake_queued();
create trigger connectors_wake after update on public.settings
  for each statement execute function public.connectors_wake_queued();

-- Connector writes (service role) -----------------------------------------------------------------------------------

-- The Notion import in one transaction: her mapping, the new patients and sessions, the links of every record matched,
-- and a queued push of the panel's records Notion does not have yet. Imported rows queue nothing.
create function public.connectors_import(p_owner uuid, p_config jsonb, p_patients jsonb, p_sessions jsonb, p_links jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.connector_tokens set config = p_config, updated_at = now() where owner = p_owner and provider = 'notion';
  if not found then
    raise exception 'notion is not connected';
  end if;
  perform set_config('eden.connector_write', 'on', true);
  insert into public.patients (id, owner, data)
  select x ->> 'id', p_owner, x from jsonb_array_elements(p_patients) x
  on conflict (owner, id) do nothing;
  -- patient_id and date come from the data (the core columns trigger).
  insert into public.sessions (id, owner, data)
  select x ->> 'id', p_owner, x from jsonb_array_elements(p_sessions) x
  on conflict (owner, id) do nothing;
  insert into public.external_links (owner, provider, entity, entity_id, external_id, meta)
  select p_owner, 'notion', x ->> 'entity', x ->> 'entity_id', x ->> 'external_id', coalesce(x -> 'meta', '{}'::jsonb)
  from jsonb_array_elements(p_links) x
  on conflict (owner, provider, entity, entity_id)
  do update set external_id = excluded.external_id, meta = excluded.meta, updated_at = now();
  perform set_config('eden.connector_write', '', true);

  perform public.connectors_enqueue(p_owner, 'notion', 'patient', p.id, 'upsert')
  from public.patients p
  where p.owner = p_owner and not exists (
    select 1 from public.external_links l where l.owner = p_owner and l.provider = 'notion' and l.entity = 'patient' and l.entity_id = p.id);
  perform public.connectors_enqueue(p_owner, 'notion', 'session', s.id, 'upsert')
  from public.sessions s
  where s.owner = p_owner and not exists (
    select 1 from public.external_links l where l.owner = p_owner and l.provider = 'notion' and l.entity = 'session' and l.entity_id = s.id);
  perform public.connectors_wake('notion');
end $$;

-- Disconnecting forgets the connection: token, links, queued work and hidden events.
create function public.connectors_forget(p_owner uuid, p_provider text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.connector_tokens where owner = p_owner and provider = p_provider;
  delete from public.external_links where owner = p_owner and provider = p_provider;
  delete from public.sync_queue where owner = p_owner and provider = p_provider;
  if p_provider = 'google' then
    delete from public.calendar_hidden where owner = p_owner;
  end if;
end $$;

-- What the panel shows per connection (signed-in user; tokens never leave the server).
create function public.connector_status()
returns table (
  provider text,
  account text,
  connected_at timestamptz,
  broken boolean,
  config jsonb,
  last_sync_at timestamptz,
  pending integer,
  failing integer,
  last_error text
) language sql stable security definer set search_path = '' as $$
  select t.provider, t.account, t.connected_at, t.broken_at is not null,
    case when t.provider = 'notion' then t.config else '{}'::jsonb end,
    (select max(q.done_at) from public.sync_queue q where q.owner = t.owner and q.provider = t.provider and q.last_error is null),
    (select count(*)::integer from public.sync_queue q where q.owner = t.owner and q.provider = t.provider and q.done_at is null),
    (select count(*)::integer from public.sync_queue q where q.owner = t.owner and q.provider = t.provider and q.done_at is null and q.attempts > 0),
    (select q.last_error from public.sync_queue q where q.owner = t.owner and q.provider = t.provider and q.done_at is null and q.attempts > 0 order by q.id desc limit 1)
  from public.connector_tokens t
  where t.owner = (select auth.uid())
$$;

revoke execute on function
  public.connectors_record_lock(uuid, text, text, text),
  public.connectors_enqueue(uuid, text, text, text, text),
  public.connectors_due(text),
  public.connectors_claim(text, integer),
  public.connectors_finish(bigint, text, text, timestamptz),
  public.connectors_wake(text),
  public.connectors_tick(),
  public.connectors_on_session(),
  public.connectors_on_patient(),
  public.connectors_on_settings(),
  public.connectors_wake_queued(),
  public.connectors_import(uuid, jsonb, jsonb, jsonb, jsonb),
  public.connectors_forget(uuid, text),
  public.connector_status()
from public, anon, authenticated;
grant execute on function
  public.connectors_claim(text, integer),
  public.connectors_finish(bigint, text, text, timestamptz),
  public.connectors_wake(text),
  public.connectors_import(uuid, jsonb, jsonb, jsonb, jsonb),
  public.connectors_forget(uuid, text)
to service_role;
grant execute on function public.connector_status() to authenticated;
