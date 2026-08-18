import { supabase } from './supabase'
import type { Project } from './types'

export interface ReportPayment {
  id: string
  project_id: string
  description: string
  amount: number
  due_date: string
  paid_at: string | null
  payment_type: string
  created_at: string
}

export interface ReportDistribution {
  id: string
  project_id: string
  employee_id: string
  amount: number
  role: string | null
}

export interface ReportEmployee {
  id: string
  full_name: string
  department_id: string
  active: boolean
}

export interface ReportDepartment {
  id: string
  name: string
}

export interface ReportsData {
  projects: Project[]
  payments: ReportPayment[]
  distributions: ReportDistribution[]
  employees: ReportEmployee[]
  departments: ReportDepartment[]
  currency: string
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export async function getReportsData(): Promise<ReportsData> {
  const db = client()
  const [projectsResult, paymentsResult, distributionsResult, employeesResult, departmentsResult, settingsResult] = await Promise.all([
    db.from('projects').select('*').order('project_date', { ascending: false }),
    db.from('payments').select('id, project_id, description, amount, due_date, paid_at, payment_type, created_at').order('due_date', { ascending: true }),
    db.from('project_distributions').select('id, project_id, employee_id, amount, role'),
    db.from('team_members').select('id, full_name, department_id, active').order('full_name'),
    db.from('departments').select('id, name').order('name'),
    db.from('workspace_settings').select('currency').limit(1).maybeSingle(),
  ])

  const firstError = [projectsResult.error, paymentsResult.error, distributionsResult.error, employeesResult.error, departmentsResult.error, settingsResult.error].find(Boolean)
  if (firstError) throw firstError

  return {
    projects: (projectsResult.data || []).map(project => ({
      ...project,
      project_value: Number(project.project_value || 0),
      company_share: Number(project.company_share || 0),
      sales_share: Number(project.sales_share || 0),
      technical_allocation: Number(project.technical_allocation || 0),
      technical_share: Number(project.technical_share || 0),
      video_share: Number(project.video_share || 0),
      referral_share: Number(project.referral_share || 0),
    })) as Project[],
    payments: (paymentsResult.data || []).map(payment => ({
      ...payment,
      amount: Number(payment.amount || 0),
    })) as ReportPayment[],
    distributions: (distributionsResult.data || []).map(distribution => ({
      ...distribution,
      amount: Number(distribution.amount || 0),
    })) as ReportDistribution[],
    employees: (employeesResult.data || []) as ReportEmployee[],
    departments: (departmentsResult.data || []) as ReportDepartment[],
    currency: settingsResult.data?.currency || 'INR',
  }
}
