-- The panel's core data (supabase/README.md): her patients, sessions and settings, the issued invoices and the VeriFactu
-- chain. Every row belongs to one account (owner = auth.uid()); public sign-ups are off, so in production that is her.
-- Domain objects keep their TypeScript shape (panel/src/domain/types.ts) in a data jsonb column; the columns beside it
-- are keys, ordering and what the triggers and the invoice functions need.

create schema private;
revoke all on schema private from public;

-- Rows -----------------------------------------------------------------------------------------------------------------

create table public.patients (
  owner uuid not null default auth.uid() references auth.users (id),
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (owner, id)
);

create table public.sessions (
  owner uuid not null default auth.uid() references auth.users (id),
  id text not null,
  -- Copied from data by a trigger, so the client sends the session once.
  patient_id text not null,
  date date not null,
  data jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (owner, id)
);
create index sessions_by_patient on public.sessions (owner, patient_id);

create table public.settings (
  owner uuid primary key default auth.uid() references auth.users (id),
  data jsonb not null,
  -- VerifactuState.mode; null until set, which the panel reads as its default mode.
  verifactu_mode text,
  updated_at timestamptz not null default clock_timestamp()
);

-- An issued invoice is never changed: a mistake is corrected by a new one. Its number is its key: VeriFactu identifies an
-- invoice by the issuer and NumSerieFactura, so a number is unique across all three series (general, the clinic's own,
-- and the rectificativas', RD 1619/2012 art. 6.1.a).
create table public.invoices (
  owner uuid not null default auth.uid() references auth.users (id),
  number text not null check (number <> ''),
  series text not null check (series in ('general', 'clinic', 'rectification')),
  year int not null,
  sequence int not null check (sequence > 0),
  data jsonb not null,
  issued_at timestamptz not null default now(),
  -- Issue order (the order a run listed them), which the panel shows and exports.
  position bigint generated always as identity,
  primary key (owner, number)
);
create index invoices_by_patient on public.invoices (owner, (data ->> 'patientId'));

-- The registros de facturación, chained by their huella in seq order. data is the record as the AEAT defines it
-- (panel/src/domain/verifactu/types.ts).
create table public.verifactu_records (
  owner uuid not null default auth.uid() references auth.users (id),
  seq bigint not null check (seq > 0),
  invoice_number text not null,
  kind text not null check (kind in ('alta', 'anulacion')),
  hash text not null check (hash ~ '^[0-9A-F]{64}$'),
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (owner, seq),
  foreign key (owner, invoice_number) references public.invoices (owner, number)
);

-- Triggers -------------------------------------------------------------------------------------------------------------

create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

create function private.session_columns() returns trigger language plpgsql set search_path = '' as $$
begin
  new.patient_id := new.data ->> 'patientId';
  new.date := (new.data ->> 'date')::date;
  new.updated_at := clock_timestamp();
  return new;
end $$;

create trigger touch before update on public.patients for each row execute function private.touch();
create trigger touch before update on public.settings for each row execute function private.touch();
create trigger columns before insert or update on public.sessions for each row execute function private.session_columns();

-- Invoices must be kept (four years), so a patient an invoice names cannot be deleted: the panel archives them instead.
create function private.keep_invoiced_patient() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.invoices i where i.owner = old.owner and i.data ->> 'patientId' = old.id) then
    raise exception 'patient % has issued invoices', old.id using errcode = 'foreign_key_violation';
  end if;
  return old;
end $$;
create trigger keep_invoiced before delete on public.patients for each row execute function private.keep_invoiced_patient();

-- Deleting a patient takes their sessions with it, in the same statement.
create function private.delete_patient_sessions() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.sessions s where s.owner = old.owner and s.patient_id = old.id;
  return old;
end $$;
create trigger delete_sessions after delete on public.patients for each row execute function private.delete_patient_sessions();

-- Append-only for every role, the service role and table owner included.
create function private.refuse_change() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'restrict_violation';
end $$;
create trigger append_only before update or delete on public.invoices for each row execute function private.refuse_change();
create trigger append_only_truncate before truncate on public.invoices for each statement execute function private.refuse_change();
create trigger append_only before update or delete on public.verifactu_records for each row execute function private.refuse_change();
create trigger append_only_truncate before truncate on public.verifactu_records for each statement execute function private.refuse_change();

-- Access ---------------------------------------------------------------------------------------------------------------

alter table public.patients enable row level security;
alter table public.sessions enable row level security;
alter table public.settings enable row level security;
alter table public.invoices enable row level security;
alter table public.verifactu_records enable row level security;

create policy own on public.patients for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy own on public.sessions for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy own_read on public.settings for select to authenticated using (owner = (select auth.uid()));
create policy own_insert on public.settings for insert to authenticated with check (owner = (select auth.uid()));
create policy own_update on public.settings for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy own_read on public.invoices for select to authenticated using (owner = (select auth.uid()));
create policy own_read on public.verifactu_records for select to authenticated using (owner = (select auth.uid()));

-- Table privileges match the policies, so a refused write is an error rather than zero rows.
revoke all on public.patients, public.sessions, public.settings, public.invoices, public.verifactu_records from anon;
revoke truncate on public.patients, public.sessions from authenticated;
-- Settings change through save_settings and issue_invoices, which keep the series (keep_issued_series below); the panel
-- updates only the VeriFactu mode itself.
revoke update, delete, truncate on public.settings from authenticated;
grant update (verifactu_mode) on public.settings to authenticated;
revoke insert, update, delete, truncate on public.invoices, public.verifactu_records from authenticated;

-- Another device sees every change as it happens.
alter publication supabase_realtime add table public.patients, public.sessions, public.settings, public.invoices;

-- Settings -------------------------------------------------------------------------------------------------------------

-- Where a series keeps its numbering in settings.data (seriesNumbering in panel/src/domain/numbering.ts); null for
-- anything else.
create function private.series_path(series text) returns text[]
language sql immutable set search_path = '' as $$
  select case series
    when 'general' then '{numbering}'::text[]
    when 'clinic' then '{clinic,numbering}'::text[]
    when 'rectification' then '{rectificationNumbering}'::text[]
  end;
$$;

-- A series with issued invoices stands at its latest one whatever a write says, so only issue_invoices moves it on and
-- no stale device, typed number or restored copy rewinds or skips it (RD 1619/2012 art. 6.1.a; keepIssuedSeries in the
-- panel applies the same rule to its copy).
-- Security definer: it runs on the panel's own inserts too, whose role cannot reach the private schema.
create function private.keep_issued_series() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  series_name text;
  path text[];
  latest jsonb;
begin
  foreach series_name in array array['general', 'clinic', 'rectification'] loop
    path := private.series_path(series_name);
    select jsonb_build_object('year', i.year, 'sequence', i.sequence) into latest
    from public.invoices i where i.owner = new.owner and i.series = series_name order by i.position desc limit 1;
    if latest is not null and jsonb_typeof(new.data #> path) = 'object' then
      new.data := jsonb_set(new.data, path || 'last'::text, latest);
    end if;
  end loop;
  return new;
end $$;
create trigger keep_issued_series before insert or update of data on public.settings
  for each row execute function private.keep_issued_series();

-- Merges the changed top-level keys into her settings (creating the row on first use), so saving one Ajustes section
-- never writes back a stale copy of another. The panel has no other way to write them (Access above).
create function public.save_settings(patch jsonb) returns public.settings
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved public.settings;
begin
  if me is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  insert into public.settings as s (owner, data) values (me, patch)
  on conflict (owner) do update set data = s.data || excluded.data
  returning * into saved;
  return saved;
end $$;

-- Issuing --------------------------------------------------------------------------------------------------------------

-- Checks that records continue the chain after previous_hash (null: the first record) and that every invoice in
-- invoices has its registro de alta among them; raises check_violation otherwise.
create function private.check_chain(previous_hash text, invoices jsonb, records jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  rec jsonb;
  previous text := previous_hash;
begin
  if jsonb_typeof(records) is distinct from 'array' or jsonb_typeof(invoices) is distinct from 'array' then
    raise exception 'invoices and records must be arrays' using errcode = 'check_violation';
  end if;
  for rec in select value from jsonb_array_elements(records) with ordinality order by ordinality loop
    if previous is null then
      if rec #>> '{Encadenamiento,PrimerRegistro}' is distinct from 'S' then
        raise exception 'the first record must open the chain' using errcode = 'check_violation';
      end if;
    elsif rec #>> '{Encadenamiento,RegistroAnterior,Huella}' is distinct from previous then
      raise exception 'record % does not follow the chain', rec ->> 'Huella' using errcode = 'check_violation';
    end if;
    previous := rec ->> 'Huella';
  end loop;
  if exists (
    select 1 from jsonb_array_elements(invoices) i
    where not exists (
      select 1 from jsonb_array_elements(records) r
      where r ->> 'tipo' = 'alta' and r #>> '{IDFactura,NumSerieFactura}' = i.value ->> 'number'
    )
  ) then
    raise exception 'every invoice needs its registro de alta' using errcode = 'check_violation';
  end if;
end $$;

-- Appends records after the owner's last one, numbering seq on from it.
create function private.append_records(me uuid, records jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  rec jsonb;
  next_seq bigint := coalesce((select max(seq) from public.verifactu_records where owner = me), 0);
begin
  for rec in select value from jsonb_array_elements(records) with ordinality order by ordinality loop
    next_seq := next_seq + 1;
    insert into public.verifactu_records (owner, seq, invoice_number, kind, hash, data)
    values (
      me,
      next_seq,
      case rec ->> 'tipo' when 'alta' then rec #>> '{IDFactura,NumSerieFactura}' else rec #>> '{IDFactura,NumSerieFacturaAnulada}' end,
      rec ->> 'tipo',
      rec ->> 'Huella',
      rec
    );
  end loop;
end $$;

-- Inserts invoices in the order given.
create function private.insert_invoices(me uuid, invoices jsonb) returns setof public.invoices
language plpgsql set search_path = '' as $$
declare
  inv jsonb;
begin
  for inv in select value from jsonb_array_elements(invoices) with ordinality order by ordinality loop
    return query insert into public.invoices (owner, number, series, year, sequence, data)
      values (me, inv ->> 'number', inv ->> 'series', (inv ->> 'year')::int, (inv ->> 'sequence')::int, inv)
      returning *;
  end loop;
end $$;

-- Where a series stands after issuing its invoices in invoices (in order) from last; raises check_violation on a gap.
create function private.advance_series(last jsonb, yearly_reset boolean, series text, invoices jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  inv jsonb;
  inv_year int;
  inv_sequence int;
  expected int;
begin
  for inv in
    select value from jsonb_array_elements(invoices) with ordinality where value ->> 'series' = series order by ordinality
  loop
    inv_year := (inv ->> 'year')::int;
    inv_sequence := (inv ->> 'sequence')::int;
    if last is null or jsonb_typeof(last) = 'null' then
      expected := 1;
    elsif inv_year < (last ->> 'year')::int then
      raise exception 'invoice % is dated before the series'' last year', inv ->> 'number' using errcode = 'check_violation';
    elsif yearly_reset and inv_year > (last ->> 'year')::int then
      expected := 1;
    else
      expected := (last ->> 'sequence')::int + 1;
    end if;
    if inv_sequence is distinct from expected then
      raise exception 'invoice % takes sequence %, expected %', inv ->> 'number', inv_sequence, expected
        using errcode = 'check_violation';
    end if;
    last := jsonb_build_object('year', inv_year, 'sequence', inv_sequence);
  end loop;
  return last;
end $$;

-- Issues a run of invoices and their VeriFactu records, all or nothing. The caller states where it believes each series
-- the run uses (expected_last: {"general": last, "clinic": last, "rectification": last}, each {year, sequence} or null)
-- and the chain (expected_hash, null before the first record) stand; if another device moved either, it raises conflict
-- (SQLSTATE PT409, HTTP 409) and nothing is written. Each series moves as advanceSeries moves it in the panel: gapless,
-- only the series its invoices name, and only one stored in settings. One run per account at a time: two devices
-- issuing at once queue on the lock, and a settings save from another device waits on the settings row.
create function public.issue_invoices(expected_last jsonb, expected_hash text, invoices jsonb, records jsonb)
returns setof public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  stored jsonb;
  stored_hash text;
  used text[];
  series_name text;
  path text[];
begin
  if me is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('eden.issue_invoices:' || me::text, 0));

  -- Held to the end: a save_settings from another device commits before this reads or after it writes, never between.
  select s.data into stored from public.settings s where s.owner = me for update;
  if not found then
    raise exception 'conflict: no settings yet' using errcode = 'PT409';
  end if;
  -- The series the run uses (check_chain below refuses anything but an array).
  used := array(
    select distinct i ->> 'series'
    from jsonb_array_elements(case jsonb_typeof(invoices) when 'array' then invoices else '[]' end) i
  );
  foreach series_name in array used loop
    if private.series_path(series_name) is null then
      raise exception 'unknown series %', series_name using errcode = 'check_violation';
    end if;
    if not coalesce(expected_last ? series_name, false) then
      raise exception 'expected_last names no last number for series %', series_name using errcode = 'check_violation';
    end if;
    if coalesce(stored #> (private.series_path(series_name) || 'last'::text), 'null') is distinct from expected_last -> series_name then
      raise exception 'conflict' using errcode = 'PT409', detail = 'The numbering or the VeriFactu chain changed since the run was built.';
    end if;
  end loop;
  stored_hash := (select r.hash from public.verifactu_records r where r.owner = me order by r.seq desc limit 1);
  if stored_hash is distinct from expected_hash then
    raise exception 'conflict' using errcode = 'PT409', detail = 'The numbering or the VeriFactu chain changed since the run was built.';
  end if;

  perform private.check_chain(stored_hash, invoices, records);
  -- A month she invoiced in her previous system takes no invoice here (settings.billedOutsideUntil); a rectificativa
  -- corrects one the panel issued.
  if exists (
    select 1 from jsonb_array_elements(invoices) i
    where i ->> 'series' <> 'rectification' and i ->> 'month' <= stored ->> 'billedOutsideUntil'
  ) then
    raise exception 'a month billed outside the panel takes no invoice' using errcode = 'check_violation';
  end if;
  foreach series_name in array used loop
    path := private.series_path(series_name);
    -- The clinic may share the general series, and the rectificativas' is stored before their first run.
    if jsonb_typeof(stored #> path) is distinct from 'object' then
      raise exception '% invoices need their own series in settings', series_name using errcode = 'check_violation';
    end if;
    -- Refuses a gap; the series' new place is written below, from the invoices themselves.
    perform private.advance_series(stored #> (path || 'last'::text), (stored #>> (path || 'yearlyReset'::text))::boolean, series_name, invoices);
  end loop;

  return query select * from private.insert_invoices(me, invoices);
  perform private.append_records(me, records);
  -- In place on the row as stored: keep_issued_series moves each series the run used to its last invoice.
  update public.settings s set data = s.data where s.owner = me;
end $$;

-- Restores the invoices and records of a downloaded copy (Ajustes > Datos), only into an account that has none: they
-- are append-only, so a copy can never replace what was issued. The copy's chain must be whole.
create function public.restore_invoices(invoices jsonb, records jsonb) returns setof public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('eden.issue_invoices:' || me::text, 0));
  if exists (select 1 from public.invoices where owner = me) or exists (select 1 from public.verifactu_records where owner = me) then
    raise exception 'conflict: the account already has invoices' using errcode = 'PT409';
  end if;
  perform private.check_chain(null, invoices, records);
  return query select * from private.insert_invoices(me, invoices);
  perform private.append_records(me, records);
  -- Each series the copy numbered now stands at its last invoice (keep_issued_series).
  update public.settings s set data = s.data where s.owner = me;
end $$;

revoke execute on function public.save_settings(jsonb), public.issue_invoices(jsonb, text, jsonb, jsonb),
  public.restore_invoices(jsonb, jsonb) from public, anon;
grant execute on function public.save_settings(jsonb), public.issue_invoices(jsonb, text, jsonb, jsonb),
  public.restore_invoices(jsonb, jsonb) to authenticated;
