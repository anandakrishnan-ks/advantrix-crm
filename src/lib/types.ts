export type UserRole = 'admin' | 'manager' | 'member'
export type ProjectStatus = 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled'

export interface Profile {
  id: string
  full_name: string
  role: UserRole
  avatar_url: string | null
}

export interface Project {
  id: string
  project_code: string
  client_name: string
  company_name: string | null
  contact_number: string | null
  email: string | null
  project_name: string
  project_value: number
  project_date: string
  project_types: string[]
  status: ProjectStatus
  referral_enabled: boolean
  referral_person_name: string | null
  referral_type: 'internal' | 'external' | null
  referral_percent: number
  video_enabled: boolean
  video_cost: number
  company_share: number
  sales_share: number
  technical_allocation: number
  technical_share: number
  video_share: number
  referral_share: number
  created_at: string
}

export interface ProjectInput {
  clientName: string
  companyName?: string
  contactNumber?: string
  email?: string
  projectName: string
  projectValue: number
  projectDate: string
  projectTypes: string[]
  referralEnabled: boolean
  referralPersonName?: string
  referralType?: 'internal' | 'external'
  referralPercent?: number
  videoEnabled: boolean
  videoCost: number
}
