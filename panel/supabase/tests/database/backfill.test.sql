-- connectors_set_since (supabase/migrations/20261209120000_backfill_since.sql): the backfill's write of a patient's
-- Notion day. Run: npm run test:db (local stack).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'ella@example.test');
insert into public.connector_tokens (owner, provider, access_token, config) values ('00000000-0000-4000-8000-00000000000a', 'notion', 'n', '{"mapping": {}}');
insert into public.patients (id, owner, data) values ('p1', '00000000-0000-4000-8000-00000000000a', '{"id": "p1", "name": "Ana López", "since": "2025-03"}');
delete from public.sync_queue;

select ok(public.connectors_set_since('00000000-0000-4000-8000-00000000000a', 'p1', '2025-03-04',
  (select updated_at from public.patients where id = 'p1')), 'it saves the day over the record as it was read');
select is((select data from public.patients where id = 'p1'), '{"id": "p1", "name": "Ana López", "since": "2025-03-04"}'::jsonb, 'changing only since');
select is((select count(*) from public.sync_queue)::int, 0, 'and queues nothing back to Notion, where the day came from');
select ok(not public.connectors_set_since('00000000-0000-4000-8000-00000000000a', 'p1', '2025-03-05', '2000-01-01 00:00:00+00'),
  'a record saved since it was read is left as it is');
select throws_ok($$select public.connectors_set_since('00000000-0000-4000-8000-00000000000a', 'p1', '2025-3-4', now())$$, '22007', null, 'it takes a day only');

set local role authenticated;
select throws_ok($$select public.connectors_set_since('00000000-0000-4000-8000-00000000000a', 'p1', '2025-03-04', now())$$, '42501', null, 'the panel cannot call it');

select * from finish();
rollback;
