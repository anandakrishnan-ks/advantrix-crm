create extension if not exists "pgcrypto";

create type public.user_role as enum ('admin', 'manager', 'member');
create type public.project_status as enum ('draft', 'pending', 'in_progress', 'completed', 'cancelled');
create type public.referral_type as enum ('internal', 'external');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.user_role not null default 'member',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_settings (
  id uuid primary key default gen_random_uuid(),
  company_percent numeric(5,2) not null default 10 check (company_percent >= 0),
  sales_percent numeric(5,2) not null default 30 check (sales_percent >= 0),
  technical_percent numeric(5,2) not null default 60 check (technical_percent >= 0),
  referral_percent numeric(5,2) not null default 10 check (referral_percent >= 0),
  currency text not null default 'INR',
  tax_percent numeric(5,2) not null default 0 check (tax_percent >= 0),
  company_logo_url text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  constraint distribution_sums_to_hundred check (company_percent + sales_percent + technical_percent = 100)
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null unique,
  department text not null check (department in ('sales', 'technical', 'video', 'management')),
  role text not null default 'member',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  project_code text not null unique default ('ADV-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5))),
  client_name text not null,
  company_name text,
  contact_number text,
  email text,
  project_name text not null,
  project_value numeric(14,2) not null check (project_value > 0),
  project_date date not null,
  project_types text[] not null default '{}',
  status public.project_status not null default 'pending',
  referral_enabled boolean not null default false,
  referral_person_name text,
  referral_type public.referral_type,
  referral_percent numeric(5,2) not null default 0 check (referral_percent >= 0 and referral_percent <= 100),
  video_enabled boolean not null default false,
  video_cost numeric(14,2) not null default 0 check (video_cost >= 0),
  company_share numeric(14,2) not null default 0,
  sales_share numeric(14,2) not null default 0,
  technical_allocation numeric(14,2) not null default 0,
  technical_share numeric(14,2) not null default 0,
  video_share numeric(14,2) not null default 0,
  referral_share numeric(14,2) not null default 0,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_team_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  team_member_id uuid not null references public.team_members(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (project_id, team_member_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  due_date date not null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))); return new; end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.workspace_settings enable row level security;
alter table public.team_members enable row level security;
alter table public.projects enable row level security;
alter table public.project_team_members enable row level security;
alter table public.payments enable row level security;

create or replace function public.current_role() returns public.user_role language sql stable security definer set search_path = public as $$ select role from public.profiles where id = auth.uid() $$;
create policy "authenticated profiles" on public.profiles for select to authenticated using (id = auth.uid() or public.current_role() in ('admin','manager'));
create policy "admin updates profiles" on public.profiles for update to authenticated using (public.current_role() = 'admin');
create policy "authenticated read settings" on public.workspace_settings for select to authenticated using (true);
create policy "admins manage settings" on public.workspace_settings for all to authenticated using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
create policy "authenticated read team" on public.team_members for select to authenticated using (true);
create policy "managers manage team" on public.team_members for all to authenticated using (public.current_role() in ('admin','manager')) with check (public.current_role() in ('admin','manager'));
create policy "authenticated read projects" on public.projects for select to authenticated using (true);
create policy "members create projects" on public.projects for insert to authenticated with check (created_by = auth.uid());
create policy "owners update projects" on public.projects for update to authenticated using (created_by = auth.uid() or public.current_role() in ('admin','manager'));
create policy "admins delete projects" on public.projects for delete to authenticated using (public.current_role() in ('admin','manager'));
create policy "authenticated project members" on public.project_team_members for select to authenticated using (true);
create policy "managers assign project members" on public.project_team_members for all to authenticated using (public.current_role() in ('admin','manager')) with check (public.current_role() in ('admin','manager'));
create policy "authenticated read payments" on public.payments for select to authenticated using (true);
create policy "managers manage payments" on public.payments for all to authenticated using (public.current_role() in ('admin','manager')) with check (public.current_role() in ('admin','manager'));
