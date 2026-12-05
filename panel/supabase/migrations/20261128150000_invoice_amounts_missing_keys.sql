-- The amounts check (20261128130000_invoice_amounts.sql) read a missing key as SQL NULL, and NULL passed it: a plpgsql IF
-- on NULL takes neither branch, so a line without its unit or an invoice without its total skipped the guards, and a
-- CHECK accepts a NULL result, so a retention without its amount was stored. Now a missing or non-numeric amount is
-- false wherever it is read, and the check answers true or false, never NULL.

-- Whole cents or units: a JSON number with no fraction; anything else, a missing key included, is not.
create or replace function private.whole(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric = trunc((value #>> '{}')::numeric) else false end;
$$;

create or replace function private.amounts_add_up(invoice jsonb) returns boolean
language plpgsql immutable security definer set search_path = '' as $$
declare
  line jsonb;
  total numeric := 0;
  rate numeric;
begin
  if (jsonb_typeof(invoice -> 'lines') = 'array' and private.whole(invoice -> 'totalCents')) is not true then
    return false;
  end if;
  for line in select value from jsonb_array_elements(invoice -> 'lines') loop
    if (private.whole(line -> 'quantity') and private.whole(line -> 'unitCents') and private.whole(line -> 'amountCents')) is not true then
      return false;
    end if;
    if ((line ->> 'amountCents')::numeric = (line ->> 'quantity')::numeric * (line ->> 'unitCents')::numeric) is not true then
      return false;
    end if;
    total := total + (line ->> 'amountCents')::numeric;
  end loop;
  if ((invoice ->> 'totalCents')::numeric = total) is not true then
    return false;
  end if;
  if not invoice ? 'retention' then
    return true;
  end if;
  if (jsonb_typeof(invoice #> '{retention,percent}') = 'number' and private.whole(invoice #> '{retention,amountCents}')) is not true then
    return false;
  end if;
  rate := (invoice #>> '{retention,percent}')::numeric;
  return coalesce(rate >= 0 and rate < 100 and rate * 100 = trunc(rate * 100)
    and (invoice #>> '{retention,amountCents}')::numeric = round(total * rate / 100), false);
end $$;
