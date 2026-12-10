-- scripts/backfill-since.mjs: saves the day of a patient's Notion "Primera sesión" as data.since. It sets
-- eden.connector_write, as the connectors' own writes do (connectors_import): the day came from Notion, so nothing is
-- queued back to it. Only over the record as the script read it (updated_at): a save from the panel since then wins.
-- True when this call saved it.
create function public.connectors_set_since(p_owner uuid, p_id text, p_since text, p_updated_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_saved integer;
begin
  if p_since !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'since must be a day' using errcode = 'invalid_datetime_format';
  end if;
  perform set_config('eden.connector_write', 'on', true);
  update public.patients set data = jsonb_set(data, '{since}', to_jsonb(p_since))
  where owner = p_owner and id = p_id and updated_at = p_updated_at;
  get diagnostics v_saved = row_count;
  perform set_config('eden.connector_write', '', true);
  return v_saved = 1;
end $$;

revoke execute on function public.connectors_set_since(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.connectors_set_since(uuid, text, text, timestamptz) to service_role;
