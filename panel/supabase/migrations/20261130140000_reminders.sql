-- Automatic email reminders (reminder-drain, supabase/functions/README.md). Off until she switches them on
-- (settings.data.reminders.emailAuto) and the project has RESEND_API_KEY: every 15 minutes pg_cron wakes the function
-- while an account has them on; it emails each upcoming session starting within her window, once, and marks it.

-- Marks a session reminded by email: remindedAt (ISO, UTC) and reminderChannel, only while it has no remindedAt and still
-- is the upcoming appointment the email named (same day and time), so a reminder sent twice at once, one she already sent
-- by WhatsApp, or a session moved while the email went out, is never marked for the wrong time. True when this call marked it. Sets
-- eden.connector_write: the mark changes nothing Google Calendar or Notion show, so it queues no sync.
create function public.reminders_mark_sent(p_owner uuid, p_session_id text, p_at timestamptz, p_date date, p_time text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_marked integer;
begin
  perform set_config('eden.connector_write', 'on', true);
  update public.sessions
  set data = data || jsonb_build_object(
    'remindedAt', to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'reminderChannel', 'email'
  )
  where owner = p_owner and id = p_session_id and coalesce(data ->> 'remindedAt', '') = ''
    and date = p_date and data ->> 'time' = p_time and data ->> 'status' = 'upcoming';
  get diagnostics v_marked = row_count;
  perform set_config('eden.connector_write', '', true);
  return v_marked = 1;
end $$;

-- Wakes reminder-drain while any account has email reminders on (no call at all otherwise). The functions URL and the
-- secret key come from Vault, as for the connector drains (connectors_wake); an environment without them sends nothing.
create function public.reminders_wake()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_key text;
begin
  if not exists (select 1 from public.settings s where s.data -> 'reminders' ->> 'emailAuto' = 'true') then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'eden_functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'eden_drain_key';
  if v_url is null or v_key is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/reminder-drain',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key)
  );
end $$;

select cron.schedule('eden-reminders', '*/15 * * * *', 'select public.reminders_wake()');

revoke execute on function public.reminders_mark_sent(uuid, text, timestamptz, date, text), public.reminders_wake() from public, anon, authenticated;
grant execute on function public.reminders_mark_sent(uuid, text, timestamptz, date, text), public.reminders_wake() to service_role;
