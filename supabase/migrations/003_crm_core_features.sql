alter table public.payments
  add column if not exists payment_type text not null default 'partial'
  check (payment_type in ('advance', 'partial', 'final'));

create index if not exists payments_project_id_idx on public.payments(project_id);
create index if not exists project_distributions_employee_id_idx on public.project_distributions(employee_id);
