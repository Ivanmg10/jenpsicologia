-- Connector queue, triggers and access rules (supabase/migrations/20261125000000_connectors.sql) on the core schema.
-- Run: npm run test:db (local stack). Data is written as postgres; access is checked as each signed-in user. A session's
-- patient_id and date come from its data (the core columns trigger), as the panel writes them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'ella@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'otra@example.test');
insert into public.settings (owner, data) values
  ('00000000-0000-4000-8000-00000000000a', '{"googleCalendar": {"calendar": "", "eventTitle": "initials", "createOnSave": true}}'),
  ('00000000-0000-4000-8000-00000000000b', '{}');
insert into public.connector_tokens (owner, provider, access_token, config) values
  ('00000000-0000-4000-8000-00000000000a', 'google', 'g', '{}'),
  ('00000000-0000-4000-8000-00000000000a', 'notion', 'n', '{"mapping": {}}');

-- A session's data as the panel stores it.
create function pg_temp.session(id text, patient text, day date, at text) returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'patientId', patient, 'date', day, 'time', at);
$$;

create temporary view open_rows as
  select provider, entity, entity_id, op, attempts, claimed_at is not null as claimed
  from public.sync_queue where done_at is null;

-- Access ------------------------------------------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in
  ('public.connector_tokens'::regclass, 'public.oauth_states'::regclass, 'public.external_links'::regclass, 'public.sync_queue'::regclass, 'public.calendar_hidden'::regclass)),
  'RLS is on for every connector table');
select ok(exists (select 1 from cron.job where jobname = 'eden-connectors' and schedule = '* * * * *'), 'the retry cron runs every minute');

-- Queueing ----------------------------------------------------------------------------------------------------------
insert into public.patients (id, owner, data) values
  ('p1', '00000000-0000-4000-8000-00000000000a', '{"id": "p1", "name": "Ana López"}'),
  ('p2', '00000000-0000-4000-8000-00000000000b', '{"id": "p2", "name": "Otra"}');
select results_eq($$select provider, entity, entity_id, op from open_rows order by provider$$,
  $$values ('notion', 'patient', 'p1', 'upsert')$$,
  'a new patient queues Notion only, and nothing for an owner without connections');

insert into public.sessions (id, owner, data) values
  ('s1', '00000000-0000-4000-8000-00000000000a', pg_temp.session('s1', 'p1', current_date + 1, '10:00'));
select results_eq($$select provider, op from open_rows where entity = 'session' order by provider$$,
  $$values ('google', 'upsert'), ('notion', 'upsert')$$,
  'a new session queues an upsert per connected provider');

update public.sessions set data = data where id = 's1';
select is((select count(*)::int from public.sync_queue where entity_id = 's1'), 2, 'an update that changes nothing queues nothing');

update public.sessions set data = data || '{"time": "11:00"}' where id = 's1';
select is((select count(*)::int from public.sync_queue where entity_id = 's1'), 2, 'a second change coalesces into the waiting row');

delete from public.sessions where id = 's1';
select results_eq($$select provider, op from open_rows where entity_id = 's1' order by provider$$,
  $$values ('google', 'delete'), ('notion', 'delete')$$,
  'a delete after an upsert leaves one waiting delete per provider');

insert into public.sessions (id, owner, data) values
  ('s1', '00000000-0000-4000-8000-00000000000a', pg_temp.session('s1', 'p1', current_date + 1, '11:00'));
select results_eq($$select provider, op from open_rows where entity_id = 's1' order by provider$$,
  $$values ('google', 'upsert'), ('notion', 'upsert')$$,
  'undoing the delete turns it back into an upsert');

-- Claims, order and retries -----------------------------------------------------------------------------------------
select is((select count(*)::int from public.connectors_claim('google', 10)), 1, 'the drain claims the waiting row');
select is((select count(*)::int from public.connectors_claim('google', 10)), 0, 'a claimed row is not claimed twice');

update public.sessions set data = data || '{"time": "12:00"}' where id = 's1';
select results_eq($$select op, claimed from open_rows where provider = 'google' and entity_id = 's1' order by claimed$$,
  $$values ('upsert', false), ('upsert', true)$$,
  'a change while the row is in flight waits in a new row');
select is((select count(*)::int from public.connectors_claim('google', 10)), 0, 'the newer row waits until the one in flight finishes');

select public.connectors_finish(q.id, 'retry', 'google 503', now() + interval '1 minute')
from public.sync_queue q where q.provider = 'google' and q.claimed_at is not null;
select results_eq($$select attempts, claimed from open_rows where provider = 'google' and entity_id = 's1'$$,
  $$values (0, false)$$,
  'a failure with a newer change waiting is superseded by it, not retried');
select is((select count(*)::int from public.connectors_claim('google', 10)), 1, 'then the newer row is claimed');

select public.connectors_finish(q.id, 'retry', 'google 503', now() + interval '1 minute')
from public.sync_queue q where q.provider = 'google' and q.claimed_at is not null;
select results_eq($$select attempts, claimed from open_rows where provider = 'google' and entity_id = 's1'$$,
  $$values (1, false)$$,
  'a failure alone is released with one more attempt');
select is((select last_error from public.sync_queue where provider = 'google' and done_at is null), 'google 503', 'and keeps the provider code');
select is((select count(*)::int from public.connectors_claim('google', 10)), 0, 'a row waiting out its backoff is not due');

update public.sync_queue set next_at = now() - interval '1 second' where provider = 'google' and done_at is null;
select is((select count(*)::int from public.connectors_claim('google', 10)), 1, 'it is due again once the backoff has passed');
select public.connectors_finish(q.id, 'done', null, null) from public.sync_queue q where q.provider = 'google' and q.claimed_at is not null;
select is((select count(*)::int from open_rows where provider = 'google'), 0, 'done closes the row');

update public.sessions set data = data || '{"time": "13:00"}' where id = 's1';
select is((select count(*)::int from public.connectors_claim('google', 10)), 1, 'a later change is claimed');
update public.sync_queue set claimed_at = now() - interval '6 minutes' where provider = 'google' and done_at is null;
select is((select count(*)::int from public.connectors_claim('google', 10)), 1, 'a row whose drain died is claimed again after the lease');
select public.connectors_finish(q.id, 'held', 'google invalid_grant', null) from public.sync_queue q where q.provider = 'google' and q.claimed_at is not null;
select results_eq($$select attempts, claimed from open_rows where provider = 'google'$$, $$values (0, false)$$, 'held releases without counting an attempt');

update public.connector_tokens set broken_at = now() where provider = 'google';
select is((select count(*)::int from public.connectors_claim('google', 10)), 0, 'nothing drains from a connection she must reconnect');
update public.connector_tokens set broken_at = null where provider = 'google';

update public.connector_tokens set config = '{}' where provider = 'notion';
select is((select count(*)::int from public.connectors_claim('notion', 10)), 0, 'Notion waits for her mapping');
update public.connector_tokens set config = '{"mapping": {}}' where provider = 'notion';
select is((select count(*)::int from public.connectors_claim('notion', 10)), 2, 'and drains once it is saved');

-- Fan-out -----------------------------------------------------------------------------------------------------------
delete from public.sync_queue;
insert into public.sessions (id, owner, data) values
  ('s-past', '00000000-0000-4000-8000-00000000000a', pg_temp.session('s-past', 'p1', current_date - 30, '10:00')),
  ('s-old', '00000000-0000-4000-8000-00000000000a', pg_temp.session('s-old', 'p1', current_date - 60, '10:00'));
insert into public.external_links (owner, provider, entity, entity_id, external_id)
  values ('00000000-0000-4000-8000-00000000000a', 'google', 'session', 's-past', 'evpast');
delete from public.sync_queue;
update public.patients set data = '{"id": "p1", "name": "Ana López García"}' where id = 'p1';
select results_eq($$select provider, entity, entity_id from open_rows order by provider, entity_id$$,
  $$values ('google', 'session', 's-past'), ('notion', 'patient', 'p1')$$,
  'a rename resyncs the events written, and makes none for a session that had none');

delete from public.sync_queue;
update public.patients set data = data || '{"archived": true}' where id = 'p1';
update public.patients set data = data - 'archived' where id = 'p1';
select results_eq($$select provider, entity, entity_id from open_rows where provider = 'google' order by entity_id$$,
  $$values ('google', 'session', 's-past')$$,
  'archiving and restoring her resyncs the events that existed and makes none for her coming session without one');

delete from public.sync_queue;
update public.settings set data = '{"googleCalendar": {"calendar": "", "eventTitle": "name", "createOnSave": true}}'
where owner = '00000000-0000-4000-8000-00000000000a';
select results_eq($$select provider, entity_id from open_rows$$, $$values ('google', 's-past')$$,
  'a calendar setting change resyncs the events already written');

-- Import ------------------------------------------------------------------------------------------------------------
delete from public.sync_queue;
select public.connectors_import('00000000-0000-4000-8000-00000000000a', '{"mapping": {"v": 2}}',
  '[{"id": "pn", "name": "Bea Ruiz"}]',
  '[{"id": "sn", "patientId": "pn", "date": "2026-10-02"}]',
  '[{"entity": "patient", "entity_id": "pn", "external_id": "page-pn"}, {"entity": "session", "entity_id": "sn", "external_id": "page-sn"},
    {"entity": "patient", "entity_id": "p1", "external_id": "page-p1"}]');
select ok(exists (select 1 from public.sessions where id = 'sn' and date = '2026-10-02' and patient_id = 'pn'), 'the import writes its rows');
select is((select config from public.connector_tokens where provider = 'notion'), '{"mapping": {"v": 2}}', 'and her mapping');
select is((select count(*)::int from public.sync_queue where entity_id in ('pn', 'sn')), 0, 'imported rows queue no write-back, to Notion or to Google');
select results_eq($$select provider, entity, entity_id from open_rows order by entity, entity_id$$,
  $$values ('notion', 'session', 's-old'), ('notion', 'session', 's-past'), ('notion', 'session', 's1')$$,
  'panel records Notion lacks are queued for it; matched ones are not');
select public.connectors_import('00000000-0000-4000-8000-00000000000a', '{"mapping": {"v": 2}}',
  '[{"id": "pn", "name": "Bea Ruiz"}]', '[]', '[{"entity": "patient", "entity_id": "pn", "external_id": "page-pn"}]');
select is((select count(*)::int from public.patients where id = 'pn'), 1, 'a second import never doubles a record');

-- What each user can see and do ---------------------------------------------------------------------------------------
insert into public.sync_queue (owner, provider, entity, entity_id, op)
  values ('00000000-0000-4000-8000-00000000000b', 'google', 'session', 'theirs', 'upsert');
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select throws_ok('select * from public.connector_tokens', '42501', null, 'the panel cannot read tokens');
select throws_ok('select * from public.oauth_states', '42501', null, 'nor the consents in progress');
select is((select count(*)::int from public.sync_queue where entity_id = 'theirs'), 0, 'she sees only her own queue');
select results_eq($$select provider, account is null, broken from public.connector_status() order by provider$$,
  $$values ('google', true, false), ('notion', true, false)$$, 'the status shows her connections');
select throws_ok($$select public.connectors_claim('google', 1)$$, '42501', null, 'the panel cannot drain');
select throws_ok($$select public.connectors_forget('00000000-0000-4000-8000-00000000000a', 'google')$$, '42501', null, 'nor disconnect without the function');
select lives_ok($$insert into public.calendar_hidden (event_id) values ('ev1')$$, 'she can hide an event');
select throws_ok($$insert into public.calendar_hidden (owner, event_id) values ('00000000-0000-4000-8000-00000000000b', 'ev2')$$,
  '42501', null, 'but not for someone else');
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.connector_status()), 0, 'another user sees no connection of hers');
select is((select count(*)::int from public.calendar_hidden), 0, 'nor her hidden events');
reset role;

select public.connectors_forget('00000000-0000-4000-8000-00000000000a', 'google');
select ok(not exists (select 1 from public.connector_tokens where provider = 'google') and not exists (select 1 from public.external_links where provider = 'google')
  and not exists (select 1 from public.calendar_hidden), 'disconnecting forgets the token, the links and the hidden events');

select * from finish();
rollback;
