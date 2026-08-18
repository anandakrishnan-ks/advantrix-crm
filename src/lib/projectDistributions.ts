import { supabase } from './supabase'

export type RecipientType = 'Employee' | 'Company' | 'Video Production' | 'Referral' | 'Other'
export type DistributionMode = 'automatic' | 'manual'

export interface DistributionRow {
  id?: string
  project_id: string
  employee_id: string | null
  recipient_type: RecipientType
  recipient_name: string
  department_id: string | null
  amount: number
  notes: string | null
  distribution_mode?: DistributionMode
}

function db() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export async function listProjectDistributions(projectId: string) {
  const { data, error } = await db().from('project_distributions')
    .select('*, team_members(id, full_name, role, department_id, departments(id, name))')
    .eq('project_id', projectId)
    .order('created_at')
  if (error) throw error
  return (data || []) as DistributionRow[]
}

export async function saveProjectDistributions(projectId: string, rows: Omit<DistributionRow, 'project_id'>[], mode: DistributionMode) {
  const client = db()
  const normalized = rows.map(row => ({
    ...row,
    project_id: projectId,
    amount: Number(row.amount),
    distribution_mode: mode,
  }))
  const invalid = normalized.find(row => row.amount < 0 || (row.recipient_type === 'Employee' && !row.employee_id))
  if (invalid) throw new Error('Every allocation must have a valid recipient and a non-negative amount.')
  const employeeIds = normalized.filter(row => row.employee_id).map(row => row.employee_id)
  if (new Set(employeeIds).size !== employeeIds.length) throw new Error('Duplicate employee allocations are not allowed.')
  const { data, error } = await client.rpc('replace_project_distributions', {
    target_project_id: projectId,
    target_mode: mode,
    rows: normalized,
  })
  if (error) throw error
  return data || []
}

export async function listDistributionAudit(projectId: string) {
  const { data, error } = await db().from('distribution_audit_log')
    .select('*, profiles(full_name)')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function getDistributionMetrics() {
  const client = db()
  const [distributionResult, projectsResult, employeesResult] = await Promise.all([
    client.from('project_distributions').select('project_id, employee_id, amount, recipient_type, distribution_mode'),
    client.from('projects').select('id, project_value, project_date, status, company_share, video_share, referral_share, other_charges'),
    client.from('team_members').select('id, full_name, department_id, departments(name)'),
  ])
  const error = [distributionResult.error, projectsResult.error, employeesResult.error].find(Boolean)
  if (error) throw error
  return {
    distributions: distributionResult.data || [],
    projects: projectsResult.data || [],
    employees: employeesResult.data || [],
  }
}
