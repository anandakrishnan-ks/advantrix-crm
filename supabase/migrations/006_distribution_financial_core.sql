-- Financial distribution extensions. Safe to run more than once.

alter table public.project_distributions
  alter column employee_id drop not null;

alter table public.project_distributions
  add column if not exists recipient_type text not null default 'Employee',
  add column if not exists recipient_name text,
  add column if not exists department_id uuid,
  add column if not exists distribution_mode text not null default 'automatic',
  add column if not exists updated_at timestamptz not null default now();

alter table public.project_distributions
  drop constraint if exists project_distributions_recipient_type_check,
  drop constraint if exists project_distributions_distribution_mode_check,
  drop constraint if exists project_distributions_employee_check,
  add constraint project_distributions_recipient_type_check
    check (recipient_type in ('Employee', 'Company', 'Video Production', 'Referral', 'Other')),
  add constraint project_distributions_distribution_mode_check
    check (distribution_mode in ('automatic', 'manual')),
  add constraint project_distributions_employee_check
    check (
      (recipient_type = 'Employee' and employee_id is not null)
      or (recipient_type <> 'Employee' and employee_id is null)
    );

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'project_distributions_department_id_fkey'
      and conrelid = 'public.project_distributions'::regclass
  ) then
    alter table public.project_distributions
      add constraint project_distributions_department_id_fkey
      foreign key (department_id) references public.departments(id)
      on delete set null;
  end if;
end
$$;

alter table public.projects
  add column if not exists distribution_mode text not null default 'automatic',
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by uuid;

alter table public.projects
  drop constraint if exists projects_distribution_mode_check;

alter table public.projects
  add constraint projects_distribution_mode_check
  check (distribution_mode in ('automatic', 'manual'));

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_locked_by_fkey'
      and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_locked_by_fkey
      foreign key (locked_by) references public.profiles(id)
      on delete set null;
  end if;
end
$$;

alter table public.project_distributions
  drop constraint if exists project_distributions_project_id_employee_id_key;

create unique index if not exists project_distributions_employee_unique
  on public.project_distributions(project_id, employee_id)
  where employee_id is not null;

create index if not exists project_distributions_project_created_idx
  on public.project_distributions(project_id, created_at);

create index if not exists project_distributions_department_idx
  on public.project_distributions(department_id);

create table if not exists public.distribution_audit_log (
  id uuid primary key default gen_random_uuid(),
  project_distribution_id uuid,
  project_id uuid,
  project_name text,
  project_code text,
  deleted_at timestamptz,
  edited_by uuid not null references public.profiles(id),
  old_amount numeric(14,2),
  new_amount numeric(14,2),
  reason text,
  created_at timestamptz not null default now()
);

alter table public.distribution_audit_log
  add column if not exists project_name text,
  add column if not exists project_code text,
  add column if not exists deleted_at timestamptz;

alter table public.distribution_audit_log
  alter column project_id drop not null;

alter table public.distribution_audit_log
  drop constraint if exists distribution_audit_log_project_id_fkey;

alter table public.distribution_audit_log
  add constraint distribution_audit_log_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;

create index if not exists distribution_audit_project_idx
  on public.distribution_audit_log(project_id, created_at desc);

create or replace function public.is_workspace_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin'::public.user_role, 'manager'::public.user_role)
  );
$$;

revoke all on function public.is_workspace_manager() from public;
grant execute on function public.is_workspace_manager() to authenticated;

create or replace function public.replace_project_distributions(
  target_project_id uuid,
  target_mode text,
  rows jsonb
)
returns setof public.project_distributions
language plpgsql
security invoker
set search_path = public
as $$
declare
  item jsonb;
  project_locked boolean;
begin
  if target_mode not in ('automatic', 'manual') then
    raise exception 'Invalid distribution mode';
  end if;

  select locked_at is not null
    into project_locked
  from public.projects
  where id = target_project_id;

  if not found then
    raise exception 'Project not found';
  end if;

  if project_locked and not exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'::public.user_role
  ) then
    raise exception 'Project distributions are locked. An administrator override is required.';
  end if;

  delete from public.project_distributions
  where project_id = target_project_id;

  for item in select value from jsonb_array_elements(coalesce(rows, '[]'::jsonb))
  loop
    insert into public.project_distributions (
      project_id,
      employee_id,
      recipient_type,
      recipient_name,
      department_id,
      amount,
      notes,
      distribution_mode
    )
    values (
      target_project_id,
      nullif(item->>'employee_id', '')::uuid,
      item->>'recipient_type',
      coalesce(item->>'recipient_name', ''),
      nullif(item->>'department_id', '')::uuid,
      (item->>'amount')::numeric,
      nullif(item->>'notes', ''),
      target_mode
    );
  end loop;

  return query
    select *
    from public.project_distributions
    where project_id = target_project_id
    order by created_at, id;
end;
$$;

revoke all on function public.replace_project_distributions(uuid, text, jsonb) from public;
grant execute on function public.replace_project_distributions(uuid, text, jsonb) to authenticated;

create or replace function public.validate_project_distribution_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  affected_project_id uuid;
  project_total numeric;
  distributed_total numeric;
begin
  affected_project_id := case when tg_op = 'DELETE' then old.project_id else new.project_id end;

  select project_value
    into project_total
  from public.projects
  where id = affected_project_id;

  select coalesce(sum(amount), 0)
    into distributed_total
  from public.project_distributions
  where project_id = affected_project_id;

  if distributed_total > project_total + 0.01 then
    raise exception 'Distribution exceeds project value by %',
      round(distributed_total - project_total, 2);
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists validate_distribution_total on public.project_distributions;

create constraint trigger validate_distribution_total
after insert or update or delete on public.project_distributions
deferrable initially deferred
for each row
execute function public.validate_project_distribution_total();

create or replace function public.validate_completed_project_distribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  distributed_total numeric;
  distribution_count integer;
begin
  if new.status in ('in_progress'::public.project_status, 'completed'::public.project_status) then
    select coalesce(sum(amount), 0)
      into distributed_total
    from public.project_distributions
    where project_id = new.id;

    select count(*)
      into distribution_count
    from public.project_distributions
    where project_id = new.id;

    if new.distribution_mode = 'manual'
      and abs(distributed_total - new.project_value) > 0.01 then
      raise exception 'Project distribution must equal project value before activation or completion';
    elsif new.distribution_mode = 'automatic'
      and distribution_count > 0
      and abs(distributed_total + new.company_share + new.video_share
        + new.other_charges - new.project_value) > 0.01 then
      raise exception 'Project distribution must equal project value before activation or completion';
    elsif new.distribution_mode = 'automatic'
      and distribution_count = 0
      and abs(new.company_share + new.sales_share + new.technical_share
        + new.video_share + new.referral_share + new.other_charges
        - new.project_value) > 0.01 then
      raise exception 'Project distribution must equal project value before activation or completion';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists validate_project_status_distribution on public.projects;

create trigger validate_project_status_distribution
before insert or update of status, project_value, company_share, sales_share,
  technical_share, video_share, referral_share, other_charges, distribution_mode
on public.projects
for each row
execute function public.validate_completed_project_distribution();

create or replace function public.audit_distribution_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
  audit_project_id uuid;
  audit_project_name text;
  audit_project_code text;
begin
  audit_project_id := case when tg_op = 'DELETE' then old.project_id else new.project_id end;
  select project_name, project_code
    into audit_project_name, audit_project_code
  from public.projects
  where id = audit_project_id;

  insert into public.distribution_audit_log (
    project_distribution_id,
    project_id,
    project_name,
    project_code,
    edited_by,
    old_amount,
    new_amount,
    reason
  )
  values (
    case when tg_op = 'DELETE' then old.id else new.id end,
    audit_project_id,
    audit_project_name,
    audit_project_code,
    auth.uid(),
    case when tg_op = 'INSERT' then null else old.amount end,
    case when tg_op = 'DELETE' then null else new.amount end,
    null
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.preserve_deleted_project_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.distribution_audit_log
  set project_name = coalesce(project_name, old.project_name),
      project_code = coalesce(project_code, old.project_code),
      deleted_at = coalesce(deleted_at, now())
  where project_id = old.id;
  return old;
end;
$$;

drop trigger if exists preserve_deleted_project_audit on public.projects;
create trigger preserve_deleted_project_audit
before delete on public.projects
for each row
execute function public.preserve_deleted_project_audit();

drop trigger if exists audit_distribution_changes on public.project_distributions;

create trigger audit_distribution_changes
after insert or update or delete on public.project_distributions
for each row
execute function public.audit_distribution_change();

alter table public.distribution_audit_log enable row level security;

drop policy if exists "authenticated read distribution audit"
  on public.distribution_audit_log;
create policy "authenticated read distribution audit"
on public.distribution_audit_log
for select to authenticated
using (true);

drop policy if exists "managers create distribution audit"
  on public.distribution_audit_log;
create policy "managers create distribution audit"
on public.distribution_audit_log
for insert to authenticated
with check (public.is_workspace_manager());
