-- Automatic email reminders (supabase/migrations/20261130140000_reminders.sql): the cron, the wake-up and the mark.
-- Run: npm run test:db (local stack). Data is written as postgres; access is checked as a signed-in user.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'ella@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'otra@example.test');
insert into public.settings (owner, data) values
  ('00000000-0000-4000-8000-00000000000a', '{"reminders": {"template": "Hola {nombre}", "windowHours": 48, "emailAuto": false}}'),
  ('00000000-0000-4000-8000-00000000000b', '{}');
-- Connected to Google, so a session change would queue a sync.
insert into public.connector_tokens (owner, provider, access_token, config) values ('00000000-0000-4000-8000-00000000000a', 'google', 'g', '{}');
insert into public.patients (id, owner, data) values ('p1', '00000000-0000-4000-8000-00000000000a', '{"id": "p1", "name": "Ana López", "email": "ana@example.test"}');
insert into public.sessions (id, owner, data) values
  ('s1', '00000000-0000-4000-8000-00000000000a', jsonb_build_object('id', 's1', 'patientId', 'p1', 'date', current_date + 1, 'time', '10:00', 'status', 'upcoming')),
  ('s2', '00000000-0000-4000-8000-00000000000a', jsonb_build_object('id', 's2', 'patientId', 'p1', 'date', current_date + 1, 'time', '11:00', 'status', 'upcoming',
    'remindedAt', '2026-11-29T10:00:00.000Z', 'reminderChannel', 'whatsapp'));
delete from public.sync_queue;

select ok(exists (select 1 from cron.job where jobname = 'eden-reminders' and schedule = '*/15 * * * *' and command = 'select public.reminders_wake()'),
  'pg_cron wakes the reminders every 15 minutes');
select ok(exists (select 1 from cron.job where jobname = 'eden-connectors' and schedule = '* * * * *'), 'and the connectors'' minute tick is still there');

-- Marking ---------------------------------------------------------------------------------------------------------
select ok(public.reminders_mark_sent('00000000-0000-4000-8000-00000000000a', 's1', '2026-11-30 09:15:00.123+00', current_date + 1, '10:00'), 'marking a session not yet reminded marks it');
select is((select data -> 'remindedAt' from public.sessions where id = 's1'), '"2026-11-30T09:15:00.123Z"'::jsonb, 'remindedAt is the ISO instant, in UTC');
select is((select data ->> 'reminderChannel' from public.sessions where id = 's1'), 'email', 'and the channel is email');
select ok(not public.reminders_mark_sent('00000000-0000-4000-8000-00000000000a', 's1', '2026-11-30 09:30:00+00', current_date + 1, '10:00'), 'a second mark of the same session marks nothing');
select is((select data -> 'remindedAt' from public.sessions where id = 's1'), '"2026-11-30T09:15:00.123Z"'::jsonb, 'and keeps the first time');
select ok(not public.reminders_mark_sent('00000000-0000-4000-8000-00000000000a', 's2', now(), current_date + 1, '11:00')
  and (select data ->> 'reminderChannel' from public.sessions where id = 's2') = 'whatsapp', 'a session she reminded by WhatsApp stays as it is');
insert into public.sessions (id, owner, data) values
  ('s3', '00000000-0000-4000-8000-00000000000a', jsonb_build_object('id', 's3', 'patientId', 'p1', 'date', current_date + 2, 'time', '12:00', 'status', 'upcoming'));
select ok(not public.reminders_mark_sent('00000000-0000-4000-8000-00000000000a', 's3', now(), current_date + 1, '10:00')
  and (select data ->> 'remindedAt' from public.sessions where id = 's3') is null, 'a session moved while its email went out is not marked: its new time still gets one');
update public.sessions set data = data || '{"status": "noShow"}' where id = 's3';
select ok(not public.reminders_mark_sent('00000000-0000-4000-8000-00000000000a', 's3', now(), current_date + 2, '12:00'), 'nor one no longer upcoming');
delete from public.sync_queue;
select is((select count(*)::int from public.sync_queue), 0, 'the mark queues no Calendar or Notion sync');

-- Waking ----------------------------------------------------------------------------------------------------------
select vault.create_secret('http://functions.test/functions/v1', 'eden_functions_url');
select vault.create_secret('sb_secret_test', 'eden_drain_key');
create temporary table queued_before as select coalesce(max(id), 0) as id from net.http_request_queue;
select public.reminders_wake();
select is((select count(*)::int from net.http_request_queue where id > (select id from queued_before)), 0, 'no account has them on: the cron calls nothing');
update public.settings set data = jsonb_set(data, '{reminders,emailAuto}', 'true') where owner = '00000000-0000-4000-8000-00000000000a';
select public.reminders_wake();
select results_eq($$select url, headers ->> 'apikey' from net.http_request_queue where id > (select id from queued_before)$$,
  $$values ('http://functions.test/functions/v1/reminder-drain', 'sb_secret_test')$$, 'with them on, it calls reminder-drain with the secret key');

-- Access ----------------------------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select throws_ok($$select public.reminders_mark_sent('00000000-0000-4000-8000-00000000000a', 's1', now(), current_date, '10:00')$$, '42501', null, 'the panel cannot mark sessions itself');
select throws_ok($$select public.reminders_wake()$$, '42501', null, 'nor wake the function');
reset role;

select * from finish();
rollback;
