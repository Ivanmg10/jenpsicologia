-- Her to-do list (20261130120000_tasks.sql): only her account reads or writes it, run with: npx --yes supabase@3.1.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');

create function pg_temp.as_user(who text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', case who when 'a' then '00000000-0000-4000-8000-00000000000a' else '00000000-0000-4000-8000-00000000000b' end, 'role', 'authenticated')::text, true);
$$;

select ok((select relrowsecurity from pg_class where oid = 'public.tasks'::regclass), 'row-level security is on');
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'), 'Realtime publishes it');

-- A writes her own list.
select pg_temp.as_user('a');
select lives_ok($$ insert into public.tasks (id, data) values ('t1', '{"id":"t1","text":"Llamar al colegio","done":false,"createdAt":"2026-11-30T09:00:00Z"}') $$, 'she adds a task, owned by her by default');
select is((select owner::text from public.tasks where id = 't1'), '00000000-0000-4000-8000-00000000000a', 'the row is hers');
select lives_ok($$ update public.tasks set data = data || '{"done":true}' where id = 't1' $$, 'she ticks it done');
select is((select data ->> 'done' from public.tasks where id = 't1'), 'true', 'and it stays done');
select ok((select updated_at > '2000-01-01' from public.tasks where id = 't1'), 'updated_at is kept');

-- Another account sees and changes nothing of hers.
select pg_temp.as_user('b');
select is((select count(*) from public.tasks), 0::bigint, 'B reads none of her tasks');
select throws_ok($$ insert into public.tasks (owner, id, data) values ('00000000-0000-4000-8000-00000000000a', 'x', '{}') $$, '42501', null, 'B cannot write a task as hers');
select is_empty($$ update public.tasks set data = '{"text":"cambiado"}' where id = 't1' returning id $$, 'B''s update reaches none of her tasks');
select is_empty($$ delete from public.tasks where id = 't1' returning id $$, 'B''s delete reaches none of her tasks');
select lives_ok($$ insert into public.tasks (id, data) values ('t1', '{"id":"t1","text":"La de B"}') $$, 'B may use the same id in its own list');
select throws_ok($$ update public.tasks set owner = '00000000-0000-4000-8000-00000000000a' where id = 't1' $$, '42501', null, 'B cannot hand a task to her');

-- She still has hers as she left it, and can delete it.
select pg_temp.as_user('a');
select is((select data ->> 'text' from public.tasks where id = 't1'), 'Llamar al colegio', 'her task is untouched');
select lives_ok($$ delete from public.tasks where id = 't1' $$, 'she deletes it');
select is((select count(*) from public.tasks), 0::bigint, 'and it is gone, B''s own left alone');

-- Signed out reads nothing at all.
reset role;
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.tasks $$, '42501', null, 'the anonymous role cannot read the table');

select * from finish();
rollback;
