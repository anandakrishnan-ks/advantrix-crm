import { supabase } from './supabase'

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export interface TeamMemberInput {
  fullName: string
  email: string
  departmentId: string
  role?: string
}

export interface PaymentInput {
  projectId: string
  description: string
  amount: number
  dueDate: string
  paymentType?: 'advance' | 'partial' | 'final'
}

export async function listTeamMembers() {
  const { data, error } = await client().from('team_members').select('*, project_distributions(amount)').order('created_at', { ascending: false })
  if (error) throw error
  return (data || []).map(member => ({
    ...member,
    earnings: (member.project_distributions || []).reduce((sum: number, distribution: { amount: number }) => sum + Number(distribution.amount || 0), 0),
  }))
}

export async function listDepartments() {
  const { data, error } = await client().from('departments').select('id, name').order('name')
  if (error) throw error
  return data || []
}

export async function createTeamMember(input: TeamMemberInput) {
  const { data, error } = await client().from('team_members').insert({
    full_name: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    department_id: input.departmentId,
    role: input.role?.trim() || 'member',
  }).select('*').single()
  if (error) throw error
  return data
}

export async function updateTeamMember(id: string, input: Partial<TeamMemberInput> & { active?: boolean }) {
  const { data, error } = await client().from('team_members').update({
    ...(input.fullName !== undefined ? { full_name: input.fullName.trim() } : {}),
    ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
    ...(input.departmentId !== undefined ? { department_id: input.departmentId } : {}),
    ...(input.role !== undefined ? { role: input.role.trim() } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  }).eq('id', id).select('*').single()
  if (error) throw error
  return data
}

export async function deleteTeamMember(id: string) {
  const { error } = await client().from('team_members').delete().eq('id', id)
  if (error) throw error
}

export async function assignTeamMember(projectId: string, teamMemberId: string) {
  const { data, error } = await client().from('project_team_members').upsert({ project_id: projectId, team_member_id: teamMemberId }).select('*').single()
  if (error) throw error
  return data
}

export async function unassignTeamMember(projectId: string, teamMemberId: string) {
  const { error } = await client().from('project_team_members').delete().eq('project_id', projectId).eq('team_member_id', teamMemberId)
  if (error) throw error
}

export async function listProjectAssignments(projectId?: string) {
  let query = client().from('project_team_members').select('project_id, team_member_id, team_members(id, full_name, email, role)')
  if (projectId) query = query.eq('project_id', projectId)
  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function listPayments() {
  const { data, error } = await client().from('payments').select('*, projects(project_code, project_name, client_name, project_value)').order('due_date', { ascending: true })
  if (error) throw error
  return data
}

export async function createPayment(input: PaymentInput) {
  const { data, error } = await client().from('payments').insert({
    project_id: input.projectId,
    description: input.description.trim(),
    amount: input.amount,
    due_date: input.dueDate,
    payment_type: input.paymentType || 'partial',
  }).select('*').single()
  if (error) throw error
  return data
}

export async function updatePayment(id: string, input: PaymentInput) {
  const { data, error } = await client().from('payments').update({
    project_id: input.projectId,
    description: input.description.trim(),
    amount: input.amount,
    due_date: input.dueDate,
    payment_type: input.paymentType || 'partial',
  }).eq('id', id).select('*').single()
  if (error) throw error
  return data
}

export async function markPaymentPaid(id: string, paid = true) {
  const { data, error } = await client().from('payments').update({ paid_at: paid ? new Date().toISOString() : null }).eq('id', id).select('*').single()
  if (error) throw error
  return data
}

export async function deletePayment(id: string) {
  const { error } = await client().from('payments').delete().eq('id', id)
  if (error) throw error
}

export async function getWorkspaceSettings() {
  const { data, error } = await client().from('workspace_settings').select('*').limit(1).maybeSingle()
  if (error) throw error
  return data
}

export async function updateWorkspaceSettings(id: string, values: Record<string, unknown>) {
  const { data, error } = await client().from('workspace_settings').update(values).eq('id', id).select('*').single()
  if (error) throw error
  return data
}

export async function saveWorkspaceSettings(values: Record<string, unknown>, id?: string) {
  const settings = { ...values, ...(id ? { id } : {}) }
  const { data, error } = await client().from('workspace_settings').upsert(settings).select('*').single()
  if (error) throw error
  return data
}

export async function deleteWorkspaceSettings(id: string) {
  const { error } = await client().from('workspace_settings').delete().eq('id', id)
  if (error) throw error
}
