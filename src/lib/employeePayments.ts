import { supabase } from './supabase'
import type { Project } from './types'

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export interface EmployeePaymentImport {
  filename: string
  importedBy: string
  projectDate: string
  fileHash?: string
  forceImport?: boolean
}

export interface ImportHistoryRecord {
  id: string
  filename: string
  file_hash: string | null
  import_date: string
  rows_imported: number
  rows_skipped: number
  rows_failed: number
  status: string
  force_import: boolean
  errors: string[]
}

export async function listImportHistory() {
  const { data, error } = await client().from('import_history')
    .select('id,filename,file_hash,import_date,rows_imported,rows_skipped,rows_failed,status,force_import,errors')
    .order('import_date', { ascending: false })
  if (error) throw error
  return (data || []) as ImportHistoryRecord[]
}

export async function findImportByHash(fileHash: string) {
  const { data, error } = await client().from('import_history')
    .select('id,filename,file_hash,import_date,rows_imported,rows_skipped,rows_failed,status,force_import,errors')
    .eq('file_hash', fileHash)
    .neq('status', 'rolled_back')
    .eq('force_import', false)
    .maybeSingle()
  if (error) throw error
  return data as ImportHistoryRecord | null
}

export async function rollbackImport(importId: string) {
  const db = client()
  const { data: history, error: historyError } = await db.from('import_history')
    .select('id,created_project_ids,created_distribution_ids,status')
    .eq('id', importId)
    .single()
  if (historyError) throw historyError
  if (history.status === 'rolled_back') return
  const distributionIds = (history.created_distribution_ids || []) as string[]
  const projectIds = (history.created_project_ids || []) as string[]
  if (distributionIds.length) {
    const { error } = await db.from('project_distributions').delete().in('id', distributionIds)
    if (error) throw error
  }

  if (projectIds.length) {
    const { error } = await db.from('projects').delete().in('id', projectIds)
    if (error) throw error
  }

  const { error } = await db.from('import_history').update({ status: 'rolled_back' }).eq('id', importId)
  if (error) throw error
}

export async function recordImportHistory(input: {
  filename: string
  importedBy: string
  fileHash: string
  forceImport: boolean
  rowsImported: number
  rowsSkipped: number
  rowsFailed: number
  createdProjectIds: string[]
  errors: string[]
}) {
  const { error } = await client().from('import_history').insert({
    filename: input.filename,
    imported_by: input.importedBy,
    file_hash: input.fileHash,
    force_import: input.forceImport,
    rows_imported: input.rowsImported,
    rows_skipped: input.rowsSkipped,
    rows_failed: input.rowsFailed,
    created_project_ids: input.createdProjectIds,
    errors: input.errors,
    status: 'completed',
  })
  if (error) throw error
}

const employees = [
  { name: 'Abhishek', aliases: ['abhishek', 'abishek'], department: 'Digital Marketing', role: 'DM' },
  { name: 'Sajini', aliases: ['sajini'], department: 'Sales', role: 'Sales, DM' },
  { name: 'Jino', aliases: ['jino'], department: 'Graphic Design', role: 'Graphic Designer' },
  { name: 'Anandhu', aliases: ['anandhu'], department: 'Web Development', role: 'Web Developer' },
] as const

const validProjects = [
  {
    projectName: 'Star Glass Logo creation',
    value: 3000,
    company: 500,
    video: 0,
    other: 0,
    allocations: [
      ['Jino', 2000],
      ['Abhishek', 400],
      ['Sajini', 100],
    ],
  },
  {
    projectName: 'Star Glass Website',
    value: 15000,
    company: 1500,
    video: 0,
    other: 0,
    allocations: [
      ['Abhishek', 4275],
      ['Sajini', 675],
      ['Anandhu', 8550],
    ],
  },
] as const

export async function importEmployeePayments({ filename, importedBy, projectDate, fileHash, forceImport = false }: EmployeePaymentImport) {
  const db = client()
  const createdProjectIds: string[] = []
  const createdDistributionIds: string[] = []
  const createdProjects: Project[] = []
  let rowsImported = 0
  const errors: string[] = []

  try {
    if (fileHash && !forceImport) {
      const prior = await findImportByHash(fileHash)
      if (prior) throw new Error(`This file was already imported on ${new Date(prior.import_date).toLocaleString()}. Use Force import to import it again.`)
    }
    const { data: departments, error: departmentError } = await db.from('departments').select('id,name')
    if (departmentError) throw departmentError
    const departmentIds = new Map((departments ?? []).map(department => [department.name, department.id]))

    const teamMemberIds = new Map<string, string>()
    for (const employee of employees) {
      const departmentId = departmentIds.get(employee.department)
      if (!departmentId) throw new Error(`Missing department: ${employee.department}`)
      const { data: existing, error: existingError } = await db
        .from('team_members')
        .select('id,full_name')
        .ilike('full_name', employee.name)
        .maybeSingle()
      if (existingError) throw existingError
      if (existing) {
        teamMemberIds.set(employee.name, existing.id)
        continue
      }
      const { data: created, error: createError } = await db.from('team_members').insert({
        full_name: employee.name,
        email: `${employee.name.toLowerCase()}@advantrix.internal`,
        department_id: departmentId,
        role: employee.role,
      }).select('id').single()
      if (createError) throw createError
      teamMemberIds.set(employee.name, created.id)
    }

    for (const project of validProjects) {
      const { data: existingProject, error: existingProjectError } = await db.from('projects')
        .select('id')
        .ilike('client_name', 'Star Glass')
        .ilike('project_name', project.projectName)
        .maybeSingle()
      if (existingProjectError) throw existingProjectError
      if (existingProject) {
        errors.push(`Skipped duplicate project: ${project.projectName}`)
        continue
      }
      const { data: createdProject, error: projectError } = await db.from('projects').insert({
        client_name: 'Star Glass',
        company_name: 'Star Glass',
        project_name: project.projectName,
        project_value: project.value,
        project_date: projectDate,
        project_types: project.projectName.toLowerCase().includes('logo') ? ['Logo Design'] : ['Website Development'],
        status: 'completed',
        company_share: project.company,
        sales_share: project.allocations.find(([name]) => name === 'Sajini')?.[1] ?? 0,
        technical_allocation: project.allocations.reduce((total, [, amount]) => total + amount, 0) - (project.allocations.find(([name]) => name === 'Sajini')?.[1] ?? 0),
        technical_share: project.allocations.reduce((total, [, amount]) => total + amount, 0) - (project.allocations.find(([name]) => name === 'Sajini')?.[1] ?? 0),
        video_enabled: project.video > 0,
        video_cost: project.video,
        video_share: project.video,
        other_charges: project.other,
        created_by: importedBy,
      }).select('*').single()
      if (projectError) throw projectError
      createdProjectIds.push(createdProject.id)
      createdProjects.push(createdProject as Project)

      const distributionRows = project.allocations.map(([name, amount]) => ({
        project_id: createdProject.id,
        employee_id: teamMemberIds.get(name),
        amount,
        role: employees.find(employee => employee.name === name)?.role,
        notes: 'Imported from Employee Payments CSV',
      }))
      const { data: savedDistributions, error: distributionError } = await db.from('project_distributions')
        .upsert(distributionRows, { onConflict: 'project_id,employee_id', ignoreDuplicates: !forceImport })
        .select('id')
      if (distributionError) throw distributionError
      savedDistributions?.forEach(row => createdDistributionIds.push(row.id))
      rowsImported += 1
    }

    const { error: queueError } = await db.from('import_queue').insert({
      filename,
      row_number: 4,
      project_name: 'Ai video And Web integration',
      project_value: 30000,
      raw_data: {
        projectName: 'Ai video And Web integration',
        projectValue: 30000,
        allocations: null,
        reason: 'Employee earnings and charge values are incomplete.',
      },
      status: 'Pending Review',
      validation_errors: ['Employee earnings are missing.', 'Company share is missing.', 'Video production and other charges are missing.'],
      created_by: importedBy,
    })
    if (queueError) throw queueError

    const { error: historyError } = await db.from('import_history').insert({
      filename,
      imported_by: importedBy,
      rows_imported: rowsImported,
      rows_skipped: 1,
      rows_failed: errors.length,
      file_hash: fileHash || null,
      force_import: forceImport,
      status: 'completed',
      created_project_ids: createdProjectIds,
      created_distribution_ids: createdDistributionIds,
      errors,
    })
    if (historyError) throw historyError
    return { projects: createdProjects, rowsImported, rowsSkipped: 1 }
  } catch (error) {
    if (createdProjectIds.length) await db.from('projects').delete().in('id', createdProjectIds)
    throw error
  }
}
