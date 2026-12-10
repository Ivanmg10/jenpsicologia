-- The core migration's guarantees, run with: npx --yes supabase@3.1.0 test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(85);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test', 'authenticated', 'authenticated');

create function pg_temp.as_user(who text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', case who when 'a' then '00000000-0000-4000-8000-00000000000a' else '00000000-0000-4000-8000-00000000000b' end, 'role', 'authenticated')::text, true);
$$;

-- An invoice and its alta record as the panel sends them (only the fields the database reads).
create function pg_temp.invoice(num text, seq int, patient text, yr int default 2026, series text default 'general') returns jsonb language sql as $$
  select jsonb_build_object('number', num, 'series', series, 'year', yr, 'sequence', seq, 'patientId', patient, 'totalCents', 6000,
    'lines', jsonb_build_array(jsonb_build_object('quantity', 1, 'unitCents', 6000, 'amountCents', 6000)));
$$;
-- Her clinic invoice: 50 basic sessions at 36 €, 1.800 €, with the clinic's 15% IRPF retention, 270 €.
create function pg_temp.clinic_invoice(num text, seq int, series text default 'general', retention jsonb default '{"percent":15,"amountCents":27000}') returns jsonb language sql as $$
  select jsonb_build_object('number', num, 'series', series, 'year', 2027, 'sequence', seq, 'kind', 'clinic', 'patientId', null, 'totalCents', 180000,
    'lines', jsonb_build_array(jsonb_build_object('description', 'Básica', 'clinicLine', 'basica', 'quantity', 50, 'unitCents', 3600, 'amountCents', 180000)),
    'retention', retention);
$$;
create function pg_temp.alta(num text, hash text, previous text) returns jsonb language sql as $$
  select jsonb_build_object('tipo', 'alta', 'IDFactura', jsonb_build_object('NumSerieFactura', num), 'Huella', hash,
    'Encadenamiento', case when previous is null then '{"PrimerRegistro":"S"}'::jsonb
      else jsonb_build_object('RegistroAnterior', jsonb_build_object('Huella', previous)) end);
$$;

-- A missing amount is no amount (20261128150000): a key the check reads as SQL NULL must not pass it.
select is(private.amounts_add_up(pg_temp.invoice('2026-001', 1, 'lucia') - 'totalCents'), false, 'an invoice without its total fails the check');
select is(private.amounts_add_up(pg_temp.invoice('2026-001', 1, 'lucia') || '{"lines":[{"unitCents":6000,"amountCents":6000}]}'), false, 'a line without its quantity fails it');
select is(private.amounts_add_up(pg_temp.invoice('2026-001', 1, 'lucia') || '{"lines":[{"quantity":1,"amountCents":6000}]}'), false, 'a line without its unit amount fails it');
select is(private.amounts_add_up(pg_temp.invoice('2026-001', 1, 'lucia') || '{"lines":[{"quantity":1,"unitCents":6000}]}'), false, 'a line without its amount fails it');
select is(private.amounts_add_up(pg_temp.clinic_invoice('2027-001', 1, retention => '{"percent":15}')), false, 'a retention without its amount fails it, false and not null');

-- A's practice: two patients, one session each, settings with her last invoice 2026-077.
select pg_temp.as_user('a');
insert into public.patients (id, data) values ('lucia', '{"id":"lucia","name":"Lucía"}'), ('raul', '{"id":"raul","name":"Raúl"}');
insert into public.sessions (id, data) values
  ('s1', '{"id":"s1","patientId":"lucia","date":"2026-10-05"}'),
  ('s2', '{"id":"s2","patientId":"raul","date":"2026-10-06"}');
-- First thing in this session: a fresh session reaches the settings triggers as the panel's role.
select lives_ok($$ insert into public.settings (data) values ('{"onboarded":false}') $$, 'the panel creates her settings row on first sign-in');
select lives_ok($$ select public.save_settings('{"numbering":{"prefix":"","includeYear":true,"digits":3,"yearlyReset":true,"last":{"year":2026,"sequence":77}}}') $$, 'save_settings merges a patch');
select lives_ok($$ select public.save_settings('{"onboarded":true}') $$, 'save_settings merges a later patch');
select is((select data -> 'numbering' -> 'last' from public.settings), '{"year":2026,"sequence":77}'::jsonb, 'a patch keeps the keys it does not name');
select is((select data ->> 'onboarded' from public.settings), 'true', 'a patch changes the keys it names');
select is((select patient_id || ' ' || date from public.sessions where id = 's1'), 'lucia 2026-10-05', 'session columns come from data');

-- Another account sees and changes nothing of A's.
select pg_temp.as_user('b');
select is((select count(*) from public.patients), 0::bigint, 'B reads none of A''s patients');
select is((select count(*) from public.sessions), 0::bigint, 'B reads none of A''s sessions');
select is((select count(*) from public.settings), 0::bigint, 'B reads none of A''s settings');
select throws_ok($$ insert into public.patients (owner, id, data) values ('00000000-0000-4000-8000-00000000000a', 'x', '{}') $$, '42501', null, 'B cannot write a row as A');
select is_empty($$ update public.patients set data = '{"name":"cambiado"}' where id = 'lucia' returning id $$, 'B''s update reaches none of A''s rows');
select is_empty($$ delete from public.sessions where id = 's1' returning id $$, 'B''s delete reaches none of A''s rows');
select lives_ok($$ insert into public.patients (id, data) values ('lucia', '{"name":"B''s own"}') $$, 'B may use the same id in its own account');
select throws_ok($$ select * from public.issue_invoices('{"general":null,"clinic":null}', null, '[]', '[]') $$, 'PT409', null, 'B without settings cannot issue');

-- Issuing.
select pg_temp.as_user('a');
select throws_ok($$ insert into public.invoices (number, series, year, sequence, data) values ('x', 'general', 2026, 1, '{}') $$, '42501', null, 'invoices are written only by issue_invoices');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":76},"clinic":null}', null, %L, %L) $$,
    jsonb_build_array(pg_temp.invoice('2026-078', 78, 'lucia')), jsonb_build_array(pg_temp.alta('2026-078', repeat('A', 64), null))),
  'PT409', 'conflict', 'a stale numbering is a conflict');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":77},"clinic":null}', %L, %L, %L) $$,
    repeat('F', 64), jsonb_build_array(pg_temp.invoice('2026-078', 78, 'lucia')), jsonb_build_array(pg_temp.alta('2026-078', repeat('A', 64), null))),
  'PT409', 'conflict', 'a stale chain is a conflict');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":77},"clinic":null}', null, %L, %L) $$,
    jsonb_build_array(pg_temp.invoice('2026-079', 79, 'lucia')), jsonb_build_array(pg_temp.alta('2026-079', repeat('A', 64), null))),
  '23514', null, 'a gap after the last number is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":77},"clinic":null}', null, %L, %L) $$,
    jsonb_build_array(pg_temp.invoice('2026-078', 78, 'lucia'), pg_temp.invoice('2026-080', 80, 'raul')),
    jsonb_build_array(pg_temp.alta('2026-078', repeat('A', 64), null), pg_temp.alta('2026-080', repeat('B', 64), repeat('A', 64)))),
  '23514', null, 'a gap inside the run is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":77},"clinic":null}', null, %L, %L) $$,
    jsonb_build_array(pg_temp.invoice('2026-078', 78, 'lucia')), jsonb_build_array(pg_temp.alta('2026-078', repeat('A', 64), repeat('C', 64)))),
  '23514', null, 'a record that does not follow the chain is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":77},"clinic":null}', null, %L, '[]') $$,
    jsonb_build_array(pg_temp.invoice('2026-078', 78, 'lucia'))),
  '23514', null, 'an invoice without its record is refused');
select is((select count(*) from public.invoices), 0::bigint, 'refused runs wrote nothing');

select is(
  (select array_agg(number order by position) from public.issue_invoices('{"general":{"year":2026,"sequence":77},"clinic":null}', null,
    jsonb_build_array(pg_temp.invoice('2026-078', 78, 'lucia'), pg_temp.invoice('2026-079', 79, 'raul')),
    jsonb_build_array(pg_temp.alta('2026-078', repeat('A', 64), null), pg_temp.alta('2026-079', repeat('B', 64), repeat('A', 64))))),
  array['2026-078', '2026-079'], 'a run that continues the series and the chain is issued');
select is((select data -> 'numbering' -> 'last' from public.settings), '{"year":2026,"sequence":79}'::jsonb, 'issuing advances the numbering');
select is((select array_agg(seq || ':' || invoice_number order by seq) from public.verifactu_records), array['1:2026-078', '2:2026-079'], 'records are chained in seq order');

-- Once a series has invoices only issue_invoices moves it: no stale device, typed number or copy (RD 1619/2012 art. 6.1.a).
select lives_ok($$ select public.save_settings('{"numbering":{"prefix":"","includeYear":true,"digits":4,"yearlyReset":true,"last":{"year":2026,"sequence":77}}}') $$, 'a device that missed the run saves a new format');
select is((select data #> '{numbering,last}' from public.settings), '{"year":2026,"sequence":79}'::jsonb, 'its stale last number does not rewind the series');
select is((select data #>> '{numbering,digits}' from public.settings), '4', 'the format it changed is kept');
select lives_ok($$ select public.save_settings('{"numbering":{"prefix":"","includeYear":true,"digits":3,"yearlyReset":true,"last":{"year":2026,"sequence":99}}}') $$, 'a number typed ahead is saved');
select is((select data #> '{numbering,last}' from public.settings), '{"year":2026,"sequence":79}'::jsonb, 'and skips nothing');
select throws_ok($$ update public.settings set data = data || '{"theme":"noche"}' $$, '42501', null, 'the panel writes settings only through save_settings');
select lives_ok($$ update public.settings set verifactu_mode = 'registro' $$, 'it sets the VeriFactu mode itself');

-- Months she invoiced in her previous system take no invoice here.
select lives_ok($$ select public.save_settings('{"billedOutsideUntil":"2026-09"}') $$, 'she says she billed outside the panel up to September');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2026,"sequence":79}}', %L, %L, %L) $$,
    repeat('B', 64), jsonb_build_array(pg_temp.invoice('2026-080', 80, 'lucia') || '{"month":"2026-09"}'), jsonb_build_array(pg_temp.alta('2026-080', repeat('9', 64), repeat('B', 64)))),
  '23514', null, 'an invoice for a month billed outside the panel is refused');
select is(
  (select array_agg(number) from public.issue_invoices('{"general":{"year":2026,"sequence":79},"clinic":null}', repeat('B', 64),
    jsonb_build_array(pg_temp.invoice('2027-001', 1, 'lucia', 2027)), jsonb_build_array(pg_temp.alta('2027-001', repeat('C', 64), repeat('B', 64))))),
  array['2027-001'], 'a new year starts again at 1');

-- The rectificativas' own series (RD 1619/2012 art. 6.1.a): stored in settings before its first run, moved alone.
select throws_ok(
  format($$ select * from public.issue_invoices('{"rectification":null}', %L, %L, %L) $$,
    repeat('C', 64), jsonb_build_array(pg_temp.invoice('R2027-001', 1, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('R2027-001', repeat('1', 64), repeat('C', 64)))),
  '23514', null, 'a rectificativa needs its series stored first');
select lives_ok(
  $$ select public.save_settings('{"rectificationNumbering":{"prefix":"R","includeYear":true,"digits":3,"yearlyReset":true,"last":null}}') $$,
  'the panel stores the rectificativas'' series');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":1}}', %L, %L, %L) $$,
    repeat('C', 64), jsonb_build_array(pg_temp.invoice('R2027-001', 1, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('R2027-001', repeat('1', 64), repeat('C', 64)))),
  '23514', null, 'a run must state the last number of every series it uses');
select throws_ok(
  format($$ select * from public.issue_invoices('{"rectification":{"year":2027,"sequence":3}}', %L, %L, %L) $$,
    repeat('C', 64), jsonb_build_array(pg_temp.invoice('R2027-001', 1, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('R2027-001', repeat('1', 64), repeat('C', 64)))),
  'PT409', 'conflict', 'a stale rectificativas'' series is a conflict');
select is(
  (select array_agg(number order by position) from public.issue_invoices('{"rectification":null}', repeat('C', 64),
    jsonb_build_array(pg_temp.invoice('R2027-001', 1, 'lucia', 2027, 'rectification'), pg_temp.invoice('R2027-002', 2, 'raul', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('R2027-001', repeat('1', 64), repeat('C', 64)), pg_temp.alta('R2027-002', repeat('2', 64), repeat('1', 64))))),
  array['R2027-001', 'R2027-002'], 'a rectification run is issued in its own series');
select is((select data -> 'rectificationNumbering' -> 'last' from public.settings), '{"year":2027,"sequence":2}'::jsonb, 'it advances the rectificativas'' series');
select is((select data -> 'numbering' -> 'last' from public.settings), '{"year":2027,"sequence":1}'::jsonb, 'and leaves the general series where it was');
select throws_ok(
  format($$ select * from public.issue_invoices('{"rectification":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('2', 64), jsonb_build_array(pg_temp.invoice('R2027-004', 4, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('R2027-004', repeat('3', 64), repeat('2', 64)))),
  '23514', null, 'a gap in the rectificativas'' series is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"rectification":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('2', 64), jsonb_build_array(pg_temp.invoice('2027-001', 3, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('2027-001', repeat('3', 64), repeat('2', 64)))),
  '23505', null, 'no two series print the same number');
select is(
  (select array_agg(number order by position) from public.issue_invoices('{"general":{"year":2027,"sequence":1},"rectification":{"year":2027,"sequence":2}}', repeat('2', 64),
    jsonb_build_array(pg_temp.invoice('2027-002', 2, 'raul', 2027), pg_temp.invoice('R2027-003', 3, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('2027-002', repeat('3', 64), repeat('2', 64)), pg_temp.alta('R2027-003', repeat('4', 64), repeat('3', 64))))),
  array['2027-002', 'R2027-003'], 'one call issues a general invoice and a rectificativa');
select is(
  (select jsonb_build_array(data #> '{numbering,last}', data #> '{rectificationNumbering,last}') from public.settings),
  '[{"year":2027,"sequence":2},{"year":2027,"sequence":3}]'::jsonb, 'each series moved to its own last number');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":2},"rectification":{"year":2027,"sequence":3}}', %L, %L, %L) $$,
    repeat('4', 64), jsonb_build_array(pg_temp.invoice('2027-003', 3, 'raul', 2027), pg_temp.invoice('R2027-005', 5, 'lucia', 2027, 'rectification')),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('5', 64), repeat('4', 64)), pg_temp.alta('R2027-005', repeat('6', 64), repeat('5', 64)))),
  '23514', null, 'a gap in either series refuses the whole run');
select is(
  (select array_agg(series || ':' || sequence order by position) from public.invoices),
  array['general:78', 'general:79', 'general:1', 'rectification:1', 'rectification:2', 'general:2', 'rectification:3'],
  'both series stay gapless and refused runs wrote nothing');

-- The amounts add up on every invoice stored: lines, total, and the clinic's retention to the cent (20261128130000).
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('4', 64), jsonb_build_array(pg_temp.clinic_invoice('2027-003', 3, retention => '{"percent":15,"amountCents":27001}')),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('7', 64), repeat('4', 64)))),
  '23514', 'new row for relation "invoices" violates check constraint "amounts_add_up"', 'a retention that is not its rate of the total is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('4', 64), jsonb_build_array(pg_temp.clinic_invoice('2027-003', 3, retention => '{"percent":15.555,"amountCents":27999}')),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('7', 64), repeat('4', 64)))),
  '23514', 'new row for relation "invoices" violates check constraint "amounts_add_up"', 'a rate with more than two decimals is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('4', 64), jsonb_build_array(pg_temp.clinic_invoice('2027-003', 3) || '{"totalCents":153000}'),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('7', 64), repeat('4', 64)))),
  '23514', 'new row for relation "invoices" violates check constraint "amounts_add_up"', 'a total that is not its lines'' sum is refused');
select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('4', 64), jsonb_build_array(pg_temp.invoice('2027-003', 3, 'raul', 2027) || '{"lines":[{"quantity":2,"unitCents":3000,"amountCents":5000}]}'),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('7', 64), repeat('4', 64)))),
  '23514', 'new row for relation "invoices" violates check constraint "amounts_add_up"', 'a line that is not its quantity times its price is refused');

select throws_ok(
  format($$ select * from public.issue_invoices('{"general":{"year":2027,"sequence":2}}', %L, %L, %L) $$,
    repeat('4', 64), jsonb_build_array(pg_temp.clinic_invoice('2027-003', 3, retention => '{"percent":15}') - 'totalCents'),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('7', 64), repeat('4', 64)))),
  '23514', 'new row for relation "invoices" violates check constraint "amounts_add_up"', 'an invoice without its total and a retention without its amount are refused');

-- Her month in one call: a patient's invoice and the clinic's continue the shared series, gapless.
select is(
  (select array_agg(number order by position) from public.issue_invoices('{"general":{"year":2027,"sequence":2}}', repeat('4', 64),
    jsonb_build_array(pg_temp.invoice('2027-003', 3, 'raul', 2027), pg_temp.clinic_invoice('2027-004', 4)),
    jsonb_build_array(pg_temp.alta('2027-003', repeat('7', 64), repeat('4', 64)), pg_temp.alta('2027-004', repeat('8', 64), repeat('7', 64))))),
  array['2027-003', '2027-004'], 'a patient''s and the clinic''s invoices are issued together in the shared series');
select is((select data -> 'retention' from public.invoices where number = '2027-004'), '{"percent":15,"amountCents":27000}'::jsonb, 'the invoice keeps its retention');
select is((select data #> '{lines,0}' from public.invoices where number = '2027-004'),
  '{"description":"Básica","clinicLine":"basica","quantity":50,"unitCents":3600,"amountCents":180000}'::jsonb, 'and its line with quantity and unit');
select is((select data #> '{numbering,last}' from public.settings), '{"year":2027,"sequence":4}'::jsonb, 'the shared series stands at the clinic''s invoice');

-- The clinic's own series: stored before its first invoice, moved alone, gapless.
select throws_ok(
  format($$ select * from public.issue_invoices('{"clinic":null}', %L, %L, %L) $$,
    repeat('8', 64), jsonb_build_array(pg_temp.clinic_invoice('C2027-001', 1, 'clinic')), jsonb_build_array(pg_temp.alta('C2027-001', repeat('D', 64), repeat('8', 64)))),
  '23514', null, 'a clinic invoice in its own series needs that series stored first');
select lives_ok(
  $$ select public.save_settings('{"clinic":{"enabled":true,"name":"Clínica","numbering":{"prefix":"C","includeYear":true,"digits":3,"yearlyReset":true,"last":null}}}') $$,
  'she gives the clinic its own series');
select is(
  (select array_agg(number order by position) from public.issue_invoices('{"general":{"year":2027,"sequence":4},"clinic":null}', repeat('8', 64),
    jsonb_build_array(pg_temp.invoice('2027-005', 5, 'lucia', 2027), pg_temp.clinic_invoice('C2027-001', 1, 'clinic')),
    jsonb_build_array(pg_temp.alta('2027-005', repeat('D', 64), repeat('8', 64)), pg_temp.alta('C2027-001', repeat('E', 64), repeat('D', 64))))),
  array['2027-005', 'C2027-001'], 'one call issues a patient''s invoice and the clinic''s in their own series');
select throws_ok(
  format($$ select * from public.issue_invoices('{"clinic":{"year":2027,"sequence":1}}', %L, %L, %L) $$,
    repeat('E', 64), jsonb_build_array(pg_temp.clinic_invoice('C2027-003', 3, 'clinic')), jsonb_build_array(pg_temp.alta('C2027-003', repeat('F', 64), repeat('E', 64)))),
  '23514', null, 'a gap in the clinic''s series is refused');

-- Append-only, for the panel and for every other role.
select throws_ok($$ update public.invoices set data = '{}' $$, '42501', null, 'the panel cannot update an invoice');
select throws_ok($$ delete from public.invoices $$, '42501', null, 'the panel cannot delete an invoice');
select throws_ok($$ delete from public.verifactu_records $$, '42501', null, 'the panel cannot delete a record');
reset role;
select throws_ok($$ update public.invoices set data = '{}' $$, '23001', null, 'not even the owner role updates an invoice');
select throws_ok($$ delete from public.invoices $$, '23001', null, 'not even the owner role deletes an invoice');
select throws_ok($$ truncate public.invoices cascade $$, '23001', null, 'nor truncates them');
select throws_ok($$ update public.verifactu_records set hash = repeat('D', 64) $$, '23001', null, 'not even the owner role rewrites a record');
select throws_ok($$ update public.invoices set data = jsonb_set(data, '{retention,amountCents}', '0') where number = '2027-004' $$, '23001', null, 'nor the retention on one');

-- Deleting patients.
select pg_temp.as_user('a');
select throws_ok($$ delete from public.patients where id = 'lucia' $$, '23503', null, 'a patient with invoices cannot be deleted');
insert into public.patients (id, data) values ('nadie', '{"id":"nadie"}');
insert into public.sessions (id, data) values ('s3', '{"id":"s3","patientId":"nadie","date":"2026-11-02"}');
select lives_ok($$ delete from public.patients where id = 'nadie' $$, 'a patient without invoices can be deleted');
select is((select count(*) from public.sessions where patient_id = 'nadie'), 0::bigint, 'their sessions go with them');

-- Restoring a copy's invoices.
select throws_ok(
  format($$ select * from public.restore_invoices(%L, %L) $$, jsonb_build_array(pg_temp.invoice('2026-001', 1, 'lucia')), jsonb_build_array(pg_temp.alta('2026-001', repeat('E', 64), null))),
  'PT409', null, 'a copy never adds invoices to an account that has them');
select pg_temp.as_user('b');
select lives_ok($$ select public.save_settings('{"numbering":{"prefix":"","includeYear":true,"digits":3,"yearlyReset":true,"last":null}}') $$, 'B sets up its numbering');
select is(
  (select array_agg(number order by position) from public.restore_invoices(jsonb_build_array(pg_temp.invoice('2026-040', 40, 'lucia')), jsonb_build_array(pg_temp.alta('2026-040', repeat('E', 64), null)))),
  array['2026-040'], 'an empty account takes a copy''s invoices with their chain');
select is((select data #> '{numbering,last}' from public.settings), '{"year":2026,"sequence":40}'::jsonb, 'and its series stands at the copy''s last invoice');
select lives_ok($$ select public.save_settings('{"numbering":{"prefix":"","includeYear":true,"digits":3,"yearlyReset":true,"last":null}}') $$, 'the copy''s settings come in after its invoices');
select is((select data #> '{numbering,last}' from public.settings), '{"year":2026,"sequence":40}'::jsonb, 'without rewinding that series');

-- The staging seed writes an account's history directly with the secret key: the check holds for the service role too,
-- on a connection that never ran it as another role.
reset role;
discard plans;
select set_config('role', 'service_role', true);
select throws_ok(
  $$ insert into public.invoices (owner, number, series, year, sequence, data) values ('00000000-0000-4000-8000-00000000000b', '2026-041', 'general', 2026, 41, pg_temp.invoice('2026-041', 41, 'lucia') || '{"totalCents":1}') $$,
  '23514', 'new row for relation "invoices" violates check constraint "amounts_add_up"', 'the service role''s insert is checked too');
select lives_ok(
  $$ insert into public.invoices (owner, number, series, year, sequence, data) values ('00000000-0000-4000-8000-00000000000b', '2026-041', 'general', 2026, 41, pg_temp.invoice('2026-041', 41, 'lucia')) $$,
  'and an invoice whose amounts add up goes in');

select * from finish();
rollback;
