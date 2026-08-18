-- Preserve distribution audit history after project deletion.
-- Safe to run independently when migration 006 was already applied.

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
