create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

insert into public.departments (name)
values
  ('Management'),
  ('Sales'),
  ('Digital Marketing'),
  ('Graphic Design'),
  ('Web Development'),
  ('Video Production'),
  ('Accounts'),
  ('Other')
on conflict (name) do nothing;

alter table public.team_members add column if not exists department_id uuid;

update public.team_members tm
set department_id = d.id
from public.departments d
where tm.department_id is null
  and d.name = case tm.department
    when 'sales' then 'Sales'
    when 'technical' then 'Other'
    when 'video' then 'Video Production'
    when 'management' then 'Management'
    else 'Other'
  end;

alter table public.team_members
  alter column department_id set not null;

alter table public.team_members
  drop constraint if exists team_members_department_check;

alter table public.team_members
  add constraint team_members_department_id_fkey
  foreign key (department_id) references public.departments(id);

alter table public.team_members drop column if exists department;

create table if not exists public.project_distributions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  employee_id uuid not null references public.team_members(id) on delete restrict,
  amount numeric(14,2) not null check (amount >= 0),
  role text,
  notes text,
  created_at timestamptz not null default now(),
  unique (project_id, employee_id)
);

alter table public.projects add column if not exists other_charges numeric(14,2) not null default 0 check (other_charges >= 0);

create table if not exists public.import_queue (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  row_number integer not null,
  project_name text not null,
  project_value numeric(14,2),
  raw_data jsonb not null,
  status text not null default 'Pending Review' check (status in ('Pending Review', 'Imported', 'Skipped')),
  validation_errors text[] not null default '{}',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.import_history (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  import_date timestamptz not null default now(),
  imported_by uuid not null references public.profiles(id),
  rows_imported integer not null default 0 check (rows_imported >= 0),
  rows_skipped integer not null default 0 check (rows_skipped >= 0),
  errors text[] not null default '{}'
);

alter table public.departments enable row level security;
alter table public.project_distributions enable row level security;
alter table public.import_queue enable row level security;
alter table public.import_history enable row level security;

create policy "authenticated read departments" on public.departments
  for select to authenticated using (true);

create policy "managers manage departments" on public.departments
  for all to authenticated
  using (public.current_role() in ('admin', 'manager'))
  with check (public.current_role() in ('admin', 'manager'));

create policy "authenticated read distributions" on public.project_distributions
  for select to authenticated using (true);

create policy "managers manage distributions" on public.project_distributions
  for all to authenticated
  using (public.current_role() in ('admin', 'manager'))
  with check (public.current_role() in ('admin', 'manager'));

create policy "authenticated read import queue" on public.import_queue
  for select to authenticated using (true);

create policy "managers manage import queue" on public.import_queue
  for all to authenticated
  using (public.current_role() in ('admin', 'manager'))
  with check (public.current_role() in ('admin', 'manager'));

create policy "authenticated read import history" on public.import_history
  for select to authenticated using (true);

create policy "managers create import history" on public.import_history
  for insert to authenticated
  with check (public.current_role() in ('admin', 'manager'));
