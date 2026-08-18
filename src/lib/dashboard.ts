import { supabase } from './supabase'
import type { Project } from './types'

export interface DashboardPayment {
  id: string
  project_id: string
  description: string
  amount: number
  due_date: string
  paid_at: string | null
  payment_type: 'advance' | 'partial' | 'final'
  created_at: string
}

export interface DashboardTeamMember {
  id: string
  full_name: string
  role: string
  active: boolean
}

export interface DashboardDistribution {
  project_id: string
  employee_id: string
  amount: number
}

export interface DashboardSettings {
  currency: string
  company_percent: number
  sales_percent: number
  technical_percent: number
  referral_percent: number
}

export interface DashboardData {
  projects: Project[]
  payments: DashboardPayment[]
  teamMembers: DashboardTeamMember[]
  distributions: DashboardDistribution[]
  settings: DashboardSettings | null
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export async function getDashboardData(): Promise<DashboardData> {
  const db = client()
  const [projectsResult, paymentsResult, membersResult, distributionsResult, settingsResult] = await Promise.all([
    db.from('projects').select('*').order('created_at', { ascending: false }),
    db.from('payments').select('id, project_id, description, amount, due_date, paid_at, payment_type, created_at').order('due_date', { ascending: true }),
    db.from('team_members').select('id, full_name, role, active').order('created_at', { ascending: false }),
    db.from('project_distributions').select('project_id, employee_id, amount'),
    db.from('workspace_settings').select('currency, company_percent, sales_percent, technical_percent, referral_percent').limit(1).maybeSingle(),
  ])

  const firstError = [projectsResult.error, paymentsResult.error, membersResult.error, distributionsResult.error, settingsResult.error].find(Boolean)
  if (firstError) throw firstError

  return {
    projects: (projectsResult.data || []) as Project[],
    payments: (paymentsResult.data || []).map(payment => ({
      ...payment,
      amount: Number(payment.amount || 0),
    })) as DashboardPayment[],
    teamMembers: (membersResult.data || []) as DashboardTeamMember[],
    distributions: (distributionsResult.data || []).map(distribution => ({
      ...distribution,
      amount: Number(distribution.amount || 0),
    })) as DashboardDistribution[],
    settings: settingsResult.data
      ? {
          ...settingsResult.data,
          company_percent: Number(settingsResult.data.company_percent || 0),
          sales_percent: Number(settingsResult.data.sales_percent || 0),
          technical_percent: Number(settingsResult.data.technical_percent || 0),
          referral_percent: Number(settingsResult.data.referral_percent || 0),
        } as DashboardSettings
      : null,
  }
}
