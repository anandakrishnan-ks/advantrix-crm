import type { ProjectInput } from './types'

export interface Distribution {
  company: number
  sales: number
  technicalAllocation: number
  technical: number
  referral: number
  video: number
  total: number
  error?: string
}

export function calculateDistribution(input: Pick<ProjectInput, 'projectValue' | 'referralEnabled' | 'referralPercent' | 'videoEnabled' | 'videoCost'>): Distribution {
  const value = Math.max(0, input.projectValue)
  const referralPercent = input.referralEnabled ? (input.referralPercent ?? 10) : 0
  const company = value * 0.1
  const referral = value * referralPercent / 100
  const sales = value * ((30 - referralPercent / 2) / 100)
  const technicalAllocation = value * ((60 - referralPercent / 2) / 100)
  const video = input.videoEnabled ? Math.min(Math.max(0, input.videoCost), technicalAllocation) : 0
  const technical = technicalAllocation - video
  const error = input.videoEnabled && input.videoCost > technicalAllocation
    ? 'Video Production Cost cannot exceed Technical Team allocation.'
    : undefined
  return { company, sales, technicalAllocation, technical, referral, video, total: company + sales + technical + referral + video, error }
}
