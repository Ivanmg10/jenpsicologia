-- Who can reach pg_net (net.http_post, net._http_response, net.http_request_queue), used by
-- supabase/migrations/20261125000000_connectors.sql and 20261130140000_reminders.sql.
-- Supabase itself grants the net schema, its tables and http_get/http_post to anon and authenticated (the
-- grant_pg_net_access event trigger, as supabase_admin); postgres, the role migrations run as, cannot revoke a grant it
-- did not make, so a migration cannot change them. What keeps them out of reach is that net is not a schema the Data API
-- serves (supabase/config.test.ts checks [api] schemas) and anon and authenticated cannot log in, so a client reaches
-- the database only through functions in the schemas it serves. This checks that none of those reaches pg_net: only
-- the two wake-ups call it, and only service_role and postgres may run them.
-- Run: npm run test:db (local stack).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is(
  array(select p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ~ '\mnet\.' order by 1),
  array['connectors_wake', 'reminders_wake'],
  'only the two wake-ups call pg_net'
);
select is_empty(
  $$select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ~ '\mnet\.' and not p.prosecdef$$,
  'both run as their owner, so no caller needs pg_net of its own'
);
select is_empty(
  $$select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'graphql_public')
      and (p.prosrc ~ '\mnet\.' or p.prosrc ~ '_wake\(')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))$$,
  'no function a client may call through the API reaches pg_net or a wake-up'
);
select ok(not has_function_privilege('anon', 'public.connectors_wake(text)', 'execute') and not has_function_privilege('authenticated', 'public.connectors_wake(text)', 'execute')
  and not has_function_privilege('anon', 'public.reminders_wake()', 'execute') and not has_function_privilege('authenticated', 'public.reminders_wake()', 'execute'),
  'anon and authenticated may run neither wake-up');
select ok(has_function_privilege('service_role', 'public.connectors_wake(text)', 'execute') and has_function_privilege('service_role', 'public.reminders_wake()', 'execute'),
  'the service role may run both');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.connectors_wake('google')$$, '42501', null, 'a signed-in account cannot wake a drain');
select throws_ok($$select public.reminders_wake()$$, '42501', null, 'nor the reminders');
reset role;

select * from finish();
rollback;
