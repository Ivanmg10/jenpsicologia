-- Her own to-do list (Hoy > Mis tareas): one row per task, its TypeScript shape (panel/src/domain/types.ts, Task) in data,
-- as the core tables keep theirs (20261124150000_core.sql). Hers alone: no connector trigger sends it to Notion or Google,
-- and Realtime shows each change on her other devices.

create table public.tasks (
  owner uuid not null default auth.uid() references auth.users (id),
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (owner, id)
);

create trigger touch before update on public.tasks for each row execute function private.touch();

alter table public.tasks enable row level security;

create policy own_read on public.tasks for select to authenticated using (owner = (select auth.uid()));
create policy own_insert on public.tasks for insert to authenticated with check (owner = (select auth.uid()));
create policy own_update on public.tasks for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy own_delete on public.tasks for delete to authenticated using (owner = (select auth.uid()));

-- Table privileges match the policies, so a refused write is an error rather than zero rows.
revoke all on public.tasks from anon;
revoke truncate on public.tasks from authenticated;

alter publication supabase_realtime add table public.tasks;
