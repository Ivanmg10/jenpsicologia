-- Every issued invoice's amounts add up (supabase/README.md, invoices): each line is its quantity times its unit amount,
-- the total is the sum of the lines, and a retention (the IRPF a business client withholds from her fees, RIRPF art.
-- 95.1: her clinic invoice) is its rate, at most two decimals and under 100, of that total, rounded to the cent half
-- away from zero, as round() does and as percentOf in panel/src/domain/clinic.ts computes it. The panel builds every
-- invoice so; a check on the table holds it for every path that inserts one (issue_invoices, restore_invoices, the
-- staging seed), whatever a stale device or a hand-made call sends.

-- Whole cents or units: a JSON number with no fraction.
create function private.whole(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(value) = 'number' and (value #>> '{}')::numeric = trunc((value #>> '{}')::numeric);
$$;

-- Security definer, as keep_issued_series: the check runs on every role's insert, and the service role (the staging
-- seed) cannot reach the private schema where it finds private.whole.
create function private.amounts_add_up(invoice jsonb) returns boolean
language plpgsql immutable security definer set search_path = '' as $$
declare
  line jsonb;
  total numeric := 0;
  rate numeric;
begin
  if jsonb_typeof(invoice -> 'lines') is distinct from 'array' or not private.whole(invoice -> 'totalCents') then
    return false;
  end if;
  for line in select value from jsonb_array_elements(invoice -> 'lines') loop
    if not (private.whole(line -> 'quantity') and private.whole(line -> 'unitCents') and private.whole(line -> 'amountCents')) then
      return false;
    end if;
    if (line ->> 'amountCents')::numeric <> (line ->> 'quantity')::numeric * (line ->> 'unitCents')::numeric then
      return false;
    end if;
    total := total + (line ->> 'amountCents')::numeric;
  end loop;
  if (invoice ->> 'totalCents')::numeric <> total then
    return false;
  end if;
  if not invoice ? 'retention' then
    return true;
  end if;
  if jsonb_typeof(invoice #> '{retention,percent}') is distinct from 'number' or not private.whole(invoice #> '{retention,amountCents}') then
    return false;
  end if;
  rate := (invoice #>> '{retention,percent}')::numeric;
  return rate >= 0 and rate < 100 and rate * 100 = trunc(rate * 100)
    and (invoice #>> '{retention,amountCents}')::numeric = round(total * rate / 100);
end $$;

alter table public.invoices add constraint amounts_add_up check (private.amounts_add_up(data));
