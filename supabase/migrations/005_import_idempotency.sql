alter table public.import_history
  add column if not exists file_hash text,
  add column if not exists force_import boolean not null default false,
  add column if not exists status text not null default 'completed',
  add column if not exists rows_failed integer not null default 0,
  add column if not exists created_project_ids uuid[] not null default '{}',
  add column if not exists created_distribution_ids uuid[] not null default '{}';

create unique index if not exists import_history_file_hash_idx
  on public.import_history(file_hash)
  where file_hash is not null and force_import = false and status <> 'rolled_back';

alter table public.import_history enable row level security;

create policy "managers update import history" on public.import_history
  for update to authenticated
  using (public.current_role() in ('admin', 'manager'))
  with check (public.current_role() in ('admin', 'manager'));

create policy "managers delete import history" on public.import_history
  for delete to authenticated
  using (public.current_role() in ('admin', 'manager'));

create index if not exists projects_client_project_name_idx
  on public.projects(client_name, project_name);
