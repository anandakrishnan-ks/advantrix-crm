do $$
begin
  alter publication supabase_realtime add table
    public.projects,
    public.payments,
    public.team_members,
    public.project_distributions,
    public.workspace_settings;
exception
  when duplicate_object then null;
end $$;
