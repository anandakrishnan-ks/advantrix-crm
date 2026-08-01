import { supabase } from './supabase'

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export interface TeamMemberInput {
  fullName: string
  email: string
  department: 'sales' | 'technical' | 'video' | 'management'
  role?: string
}

export interface PaymentInput {
  projectId: string
  description: string
  amount: number
  dueDate: string
}

export async function listTeamMembers() {
  const { data, error } = await client().from('team_members').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createTeamMember(input: TeamMemberInput) {
  const { data, error } = await client().from('team_members').insert({
    full_name: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    department: input.department,
    role: input.role?.trim() || 'member',
  }).select('*').single()
  if (error) throw error
  return data
}

export async function updateTeamMember(id: string, input: Partial<TeamMemberInput> & { active?: boolean }) {
  const { data, error } = await client().from('team_members').update({
    ...(input.fullName !== undefined ? { full_name: input.fullName.trim() } : {}),
    ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
    ...(input.department !== undefined ? { department: input.department } : {}),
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

export async function listPayments() {
  const { data, error } = await client().from('payments').select('*, projects(project_code, project_name, client_name)').order('due_date', { ascending: true })
  if (error) throw error
  return data
}

export async function createPayment(input: PaymentInput) {
  const { data, error } = await client().from('payments').insert({
    project_id: input.projectId,
    description: input.description.trim(),
    amount: input.amount,
    due_date: input.dueDate,
  }).select('*').single()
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
