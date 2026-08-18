import { supabase } from './supabase'
import { calculateDistribution } from './distribution'
import type { Project, ProjectInput, ProjectStatus } from './types'
import { saveProjectDistributions } from './projectDistributions'

export function normalizeReferralType(value: unknown): 'internal' | 'external' | null {
  if (value == null || String(value).trim() === '') return null
  const normalized = String(value).trim().toLowerCase()
  if (normalized === 'internal' || normalized === 'external') return normalized
  throw new Error('Referral type must be Internal or External.')
}

function assertClient() {
  if (!supabase) throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  return supabase
}

function toRow(input: ProjectInput, createdBy?: string) {
  const distribution = calculateDistribution(input)
  if (distribution.error) throw new Error(distribution.error)
  return {
    client_name: input.clientName.trim(),
    company_name: input.companyName?.trim() || null,
    contact_number: input.contactNumber?.trim() || null,
    email: input.email?.trim().toLowerCase() || null,
    project_name: input.projectName.trim(),
    project_value: input.projectValue,
    project_date: input.projectDate,
    project_types: input.projectTypes,
    referral_enabled: input.referralEnabled,
    referral_person_name: input.referralPersonName?.trim() || null,
    referral_type: input.referralEnabled ? normalizeReferralType(input.referralType) : null,
    referral_percent: input.referralEnabled ? (input.referralPercent ?? 10) : 0,
    video_enabled: input.videoEnabled,
    video_cost: input.videoEnabled ? input.videoCost : 0,
    company_share: distribution.company,
    sales_share: distribution.sales,
    technical_allocation: distribution.technicalAllocation,
    technical_share: distribution.technical,
    video_share: distribution.video,
    referral_share: distribution.referral,
    ...(createdBy ? { created_by: createdBy } : {}),
  }
}

export async function listProjects(): Promise<Project[]> {
  const client = assertClient()
  const { data, error } = await client.from('projects').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data as Project[]
}

export async function createProject(input: ProjectInput): Promise<Project> {
  const client = assertClient()
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError || !userData.user) throw userError ?? new Error('You must be signed in to create a project.')
  const { data, error } = await client.from('projects').insert(toRow(input, userData.user.id)).select('*').single()
  if (error) throw error
  if (input.distributionMode === 'manual' && input.distributionRows) {
    await saveProjectDistributions(data.id, input.distributionRows.map(row => ({
      employee_id: row.employeeId,
      recipient_type: row.recipientType,
      recipient_name: row.recipientName,
      department_id: row.departmentId || null,
      amount: row.amount,
      notes: row.notes || null,
    })), 'manual')
  }
  return data as Project
}

export async function createProjects(inputs: ProjectInput[]): Promise<Project[]> {
  const client = assertClient()
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError || !userData.user) throw userError ?? new Error('You must be signed in to import projects.')
  const rows = inputs.map(input => ({ ...toRow(input), created_by: userData.user.id }))
  const { data, error } = await client.from('projects').insert(rows).select('*')
  if (error) throw error
  return data as Project[]
}

export async function updateProject(id: string, input: ProjectInput): Promise<Project> {
  const client = assertClient()
  const { data, error } = await client.from('projects').update(toRow(input)).eq('id', id).select('*').single()
  if (error) throw error
  if (input.distributionMode === 'manual' && input.distributionRows) {
    await saveProjectDistributions(data.id, input.distributionRows.map(row => ({
      employee_id: row.employeeId,
      recipient_type: row.recipientType,
      recipient_name: row.recipientName,
      department_id: row.departmentId || null,
      amount: row.amount,
      notes: row.notes || null,
    })), 'manual')
  }
  return data as Project
}

export async function updateProjectStatus(id: string, status: ProjectStatus): Promise<void> {
  const client = assertClient()
  const { error } = await client.from('projects').update({ status }).eq('id', id)
  if (error) throw error
}

export async function deleteProject(id: string): Promise<void> {
  const client = assertClient()
  const { error } = await client.from('projects').delete().eq('id', id)
  if (error) throw error
}

export async function duplicateProject(id: string): Promise<Project> {
  const client = assertClient()
  const { data: source, error: sourceError } = await client.from('projects').select('*').eq('id', id).single()
  if (sourceError) throw sourceError
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError || !userData.user) throw userError ?? new Error('You must be signed in to duplicate a project.')
  const { id: _id, project_code: _code, created_at: _createdAt, updated_at: _updatedAt, ...copy } = source
  const { data, error } = await client.from('projects').insert({
    ...copy,
    project_name: `${source.project_name} (Copy)`,
    status: 'draft',
    created_by: userData.user.id,
  }).select('*').single()
  if (error) throw error
  return data as Project
}
