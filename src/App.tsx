import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import {
  ArrowUpRight, BarChart3, Bell, BriefcaseBusiness, Calculator, CalendarDays,
  ChevronDown, CircleDollarSign, Download, FileBarChart, FileText, Pencil, Copy,
  LayoutDashboard, LogOut, Menu, Moon, MoreHorizontal, PackagePlus,
  FileSpreadsheet, Plus, Search, Settings, ShieldCheck, Sun, TrendingUp, RefreshCw,
  UsersRound, WalletCards, X, Zap,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart, Line, LineChart,
} from 'recharts'
import * as XLSX from 'xlsx'
import { useAuth } from './lib/auth'
import { getDashboardData, type DashboardData } from './lib/dashboard'
import { createProject, createProjects, deleteProject, duplicateProject, listProjects, normalizeReferralType, updateProject, updateProjectStatus } from './lib/projects'
import { findImportByHash, importEmployeePayments, listImportHistory, recordImportHistory, rollbackImport, type ImportHistoryRecord } from './lib/employeePayments'
import { calculateDistribution } from './lib/distribution'
import { getReportsData, type ReportsData } from './lib/reports'
import { listProjectDistributions } from './lib/projectDistributions'
import { assignTeamMember, createPayment, createTeamMember, deletePayment, deleteTeamMember, deleteWorkspaceSettings, getWorkspaceSettings, listDepartments, listPayments, listProjectAssignments, listTeamMembers, markPaymentPaid, saveWorkspaceSettings, unassignTeamMember, updatePayment, updateTeamMember, type PaymentInput, type TeamMemberInput } from './lib/workspace'
import { supabase } from './lib/supabase'
import type { Project, ProjectInput, ProjectStatus, UserRole } from './lib/types'

type Page = 'Dashboard' | 'New Project' | 'Projects' | 'Calculator' | 'Import Data' | 'Team Management' | 'Payments' | 'Reports' | 'Analytics' | 'Settings' | 'Unauthorized'

const navGroups = [
  { label: 'Workspace', items: [['Dashboard', LayoutDashboard], ['New Project', PackagePlus], ['Projects', BriefcaseBusiness], ['Calculator', Calculator], ['Import Data', FileSpreadsheet]] },
  { label: 'Manage', items: [['Team Management', UsersRound], ['Payments', WalletCards], ['Reports', FileBarChart], ['Analytics', BarChart3]] },
  { label: 'System', items: [['Settings', Settings]] },
] as const
const allRoles: readonly UserRole[] = ['admin', 'manager', 'member']
const pageAccess: Record<Exclude<Page, 'Unauthorized'>, readonly UserRole[]> = {
  Dashboard: allRoles,
  'New Project': allRoles,
  Projects: allRoles,
  Calculator: allRoles,
  'Import Data': ['admin', 'manager'],
  'Team Management': ['admin', 'manager'],
  Payments: ['admin', 'manager'],
  Reports: ['admin', 'manager'],
  Analytics: ['admin', 'manager'],
  Settings: ['admin'],
}

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`
function toProjectRow(project: Project) {
  const initials = project.client_name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
  return { id: project.id, code: project.project_code, client: project.client_name, project: project.project_name, type: project.project_types[0] || 'General', amount: Number(project.project_value || 0), date: project.project_date, status: project.status === 'in_progress' ? 'In progress' : project.status[0].toUpperCase() + project.status.slice(1), initials, tone: 'blue', company: Number(project.company_share || 0), sales: Number(project.sales_share || 0), technical: Number(project.technical_share || 0), video: Number(project.video_share || 0), referral: Number(project.referral_share || 0) }
}

function LoginScreen({ onSignIn, message }: { onSignIn: (email: string, password: string) => Promise<void>; message?: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(message || '')
  const [submitting, setSubmitting] = useState(false)
  useEffect(() => { setError(message || '') }, [message])
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email || !password) { setError('Email and password are required.'); return }
    setSubmitting(true); setError('')
    try { await onSignIn(email, password) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to sign in.') } finally { setSubmitting(false) }
  }
  return <div className="auth-screen"><form className="panel auth-card" onSubmit={submit}><div className="brand auth-brand"><div className="brand-mark"><Zap size={16} fill="currentColor" /></div><div><strong>THE ADVANTRIX</strong><span>Work Share</span></div></div><div className="eyebrow">Secure workspace</div><h1>Sign in to Advantrix</h1><p>Use your workspace credentials to continue.</p><label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@company.com" /></label><label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="••••••••" /></label>{error && <div className="error-message">{error}</div>}<button className="primary-button wide-button" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button></form></div>
}

function UnauthorizedPage({ message, onBack, onSignOut, signingOut }: { message: string; onBack: () => void; onSignOut: () => void; signingOut: boolean }) {
  return <div className="auth-screen"><div className="panel auth-card"><div className="brand auth-brand"><div className="brand-mark"><ShieldCheck size={16} /></div><div><strong>THE ADVANTRIX</strong><span>Work Share</span></div></div><div className="eyebrow">Access control</div><h1>Access restricted</h1><p>{message}</p><div style={{ display: 'flex', gap: 8, marginTop: 20 }}><button className="secondary-button" onClick={onBack}>Back to dashboard</button><button className="primary-button" onClick={onSignOut} disabled={signingOut}><LogOut size={15} />{signingOut ? 'Signing out…' : 'Sign out'}</button></div></div></div>
}

function App() {
  const auth = useAuth()
  const [page, setPage] = useState<Page>('Dashboard')
  const [dark, setDark] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [remoteProjects, setRemoteProjects] = useState<Project[]>([])
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [dataError, setDataError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const refreshProjects = () => listProjects().then(setRemoteProjects).catch(error => setDataError(error instanceof Error ? error.message : 'Unable to load projects.'))
  const refreshDashboard = () => getDashboardData().then(setDashboardData).catch(error => setDataError(error instanceof Error ? error.message : 'Unable to load dashboard.'))

  useEffect(() => {
    if (!auth.session) return
    void refreshProjects()
    void refreshDashboard()
    if (!supabase) return
    const realtimeClient = supabase
    const channel = realtimeClient
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => { void refreshProjects(); void refreshDashboard() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => { void refreshDashboard() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_members' }, () => { void refreshDashboard() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_distributions' }, () => { void refreshDashboard() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_settings' }, () => { void refreshDashboard() })
      .subscribe()
    return () => { void realtimeClient.removeChannel(channel) }
  }, [auth.session])

  const canAccessPage = (target: Exclude<Page, 'Unauthorized'>) => auth.can(pageAccess[target])
  const navigateTo = (target: Page) => {
    if (target !== 'Unauthorized' && !canAccessPage(target)) {
      setPage('Unauthorized')
      setMobileNav(false)
      return
    }
    setPage(target)
    setMobileNav(false)
  }
  useEffect(() => {
    if (page !== 'Unauthorized' && !canAccessPage(page)) setPage('Unauthorized')
    if (page === 'Unauthorized' && auth.profile && canAccessPage('Dashboard')) setPage('Dashboard')
  }, [auth.profile, auth.configured, page])
  const handleSignOut = async () => {
    setSigningOut(true)
    setDataError('')
    try {
      await auth.signOut()
    } catch (reason) {
      setDataError(reason instanceof Error ? reason.message : 'Unable to sign out.')
    } finally {
      setSigningOut(false)
    }
  }

  if (auth.loading) return <div className="auth-loading">Loading your workspace…</div>
  if (auth.configured && !auth.session) return <LoginScreen onSignIn={auth.signIn} message={auth.sessionTimedOut ? 'Your session expired after a period of inactivity. Sign in again to continue.' : auth.authError || undefined} />
  if (auth.configured && !auth.profile) return <UnauthorizedPage message={auth.authError || 'Your account is not authorized for this workspace.'} onBack={() => navigateTo('Dashboard')} onSignOut={() => void handleSignOut()} signingOut={signingOut} />
  const displayedProjects = remoteProjects.map(toProjectRow)
  const visibleNavGroups = navGroups.map(group => ({ ...group, items: group.items.filter(([label]) => canAccessPage(label)) })).filter(group => group.items.length > 0)
  const roleLabel = auth.profile?.role ? `${auth.profile.role[0].toUpperCase()}${auth.profile.role.slice(1)} workspace` : 'Demo workspace'

  return (
    <div className={`app-shell ${dark ? 'dark' : ''}`}>
      <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Zap size={16} fill="currentColor" /></div>
          <div><strong>THE ADVANTRIX</strong><span>Work Share</span></div>
          <button className="icon-button mobile-close" onClick={() => setMobileNav(false)}><X size={18} /></button>
        </div>
        <div className="workspace-switcher"><div className="workspace-avatar">A</div><div><b>Advantrix HQ</b><span>{roleLabel}</span></div><ChevronDown size={15} /></div>
        <nav>
          {visibleNavGroups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(([label, Icon]) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => navigateTo(label)}><Icon size={17} /><span>{label}</span>{label === 'Projects' && <em>{remoteProjects.length || 0}</em>}</button>)}</div>)}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><ShieldCheck size={17} /><div><b>All systems operational</b><span>Data synced just now</span></div></div><div className="profile"><div className="profile-avatar">{(auth.profile?.full_name || 'A').slice(0, 2).toUpperCase()}</div><div><b>{auth.profile?.full_name || 'Administrator'}</b><span>{auth.profile?.role || 'Administrator'}</span></div><button className="icon-button" onClick={() => void handleSignOut()} disabled={signingOut} aria-label="Log out" title="Log out"><LogOut size={17} /></button><MoreHorizontal size={18} /></div></div>
      </aside>
      <main className="main">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>{page}</b></div><div className="top-actions"><div className="search"><Search size={16} /><input placeholder="Search anything..." /><kbd>⌘ K</kbd></div><button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={18} /> : <Moon size={18} />}</button><div className="notification-wrap"><button className="icon-button" onClick={() => setShowNotifications(!showNotifications)}><Bell size={18} /></button>{showNotifications && <div className="notification-popover"><b>Notifications</b><p>No new notifications</p></div>}</div><div className="top-avatar">{(auth.profile?.full_name || 'A').slice(0, 2).toUpperCase()}</div></div></header>
        <div className="content">{dataError && <div className="error-message global-error">{dataError}</div>}{page === 'Unauthorized' ? <UnauthorizedPage message="You do not have permission to view this page." onBack={() => navigateTo('Dashboard')} onSignOut={() => void handleSignOut()} signingOut={signingOut} /> : page === 'Dashboard' ? dashboardData ? <Dashboard onNew={() => navigateTo('New Project')} data={dashboardData} userName={auth.profile?.full_name || 'Administrator'} /> : <div className="auth-loading">Loading live dashboard…</div> : page === 'New Project' || page === 'Calculator' ? <CalculatorPage mode={page} onBack={() => navigateTo('Dashboard')} onCreated={project => { setRemoteProjects(current => [project, ...current]); navigateTo('Projects') }} /> : page === 'Projects' ? <ProjectsPage onNew={() => navigateTo('New Project')} projects={remoteProjects} onChanged={refreshProjects} canManage={auth.can(['admin', 'manager'])} /> : page === 'Import Data' ? <ImportDataPage onImported={imported => { setRemoteProjects(current => [...imported, ...current]); navigateTo('Projects') }} /> : page === 'Team Management' ? <TeamManagementPage projects={remoteProjects} /> : page === 'Payments' ? <PaymentsPage projects={remoteProjects} onRefresh={refreshProjects} /> : page === 'Reports' ? <ReportsPage /> : page === 'Analytics' ? <AnalyticsPage /> : page === 'Settings' ? <SettingsPage /> : <PlaceholderPage page={page} onNew={() => navigateTo('New Project')} />}</div>
      </main>
    </div>
  )
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ onNew, data, userName }: { onNew: () => void; data: DashboardData; userName: string }) {
  const projects = data.projects
  const payments = data.payments
  const totalRevenue = projects.reduce((total, project) => total + Number(project.project_value || 0), 0)
  const paidRevenue = payments.filter(payment => payment.paid_at).reduce((total, payment) => total + payment.amount, 0)
  const pendingRevenue = Math.max(0, totalRevenue - paidRevenue)
  const companyEarnings = projects.reduce((total, project) => total + Number(project.company_share || 0), 0)
  const salesEarnings = projects.reduce((total, project) => total + Number(project.sales_share || 0), 0)
  const technicalEarnings = projects.reduce((total, project) => total + Number(project.technical_share || 0), 0)
  const videoEarnings = projects.reduce((total, project) => total + Number(project.video_share || 0), 0)
  const referralEarnings = projects.reduce((total, project) => total + Number(project.referral_share || 0), 0)
  const now = new Date()
  const year = now.getFullYear()
  const currentMonthRevenue = projects.filter(project => {
    const date = new Date(project.project_date)
    return date.getFullYear() === year && date.getMonth() === now.getMonth()
  }).reduce((total, project) => total + Number(project.project_value || 0), 0)
  const monthlyRevenue = Array.from({ length: 12 }, (_, index) => ({
    month: new Date(year, index, 1).toLocaleString('en-US', { month: 'short' }),
    revenue: projects.filter(project => {
      const date = new Date(project.project_date)
      return date.getFullYear() === year && date.getMonth() === index
    }).reduce((total, project) => total + Number(project.project_value || 0), 0),
  }))
  const dashboardMoney = (value: number) => {
    const currency = data.settings?.currency || 'INR'
    try {
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
    } catch {
      return money(value)
    }
  }
  const actualPercent = (amount: number) => totalRevenue ? amount / totalRevenue * 100 : 0
  const configuredPercent = (amount: number, configured: number | undefined) => configured ?? actualPercent(amount)
  const departmentData = [
    { name: 'Company', value: actualPercent(companyEarnings), amount: dashboardMoney(companyEarnings), color: '#2563eb' },
    { name: 'Sales', value: actualPercent(salesEarnings), amount: dashboardMoney(salesEarnings), color: '#8b5cf6' },
    { name: 'Technical', value: actualPercent(technicalEarnings), amount: dashboardMoney(technicalEarnings), color: '#14b8a6' },
    { name: 'Video', value: actualPercent(videoEarnings), amount: dashboardMoney(videoEarnings), color: '#f59e0b' },
    { name: 'Referral', value: actualPercent(referralEarnings), amount: dashboardMoney(referralEarnings), color: '#ec4899' },
  ]
  const kpis = [
    ['Total revenue', dashboardMoney(totalRevenue), 'Live', CircleDollarSign, 'blue', `${projects.length} projects`],
    ['Active projects', String(projects.filter(project => project.status === 'in_progress' || project.status === 'pending').length), 'Live', BriefcaseBusiness, 'violet', 'current pipeline'],
    ['Company earnings', dashboardMoney(companyEarnings), `${configuredPercent(companyEarnings, data.settings?.company_percent).toFixed(1)}%`, WalletCards, 'indigo', 'workspace share'],
    ['Sales earnings', dashboardMoney(salesEarnings), `${configuredPercent(salesEarnings, data.settings?.sales_percent).toFixed(1)}%`, TrendingUp, 'purple', 'workspace share'],
    ['Technical earnings', dashboardMoney(technicalEarnings), `${configuredPercent(technicalEarnings, data.settings?.technical_percent).toFixed(1)}%`, Zap, 'teal', 'workspace share'],
    ['Pending revenue', dashboardMoney(pendingRevenue), `${payments.filter(payment => !payment.paid_at).length} payments`, WalletCards, 'orange', 'unpaid balance'],
    ['Monthly revenue', dashboardMoney(currentMonthRevenue), now.toLocaleString('en-US', { month: 'short' }), CalendarDays, 'blue', String(year)],
    ['Paid revenue', dashboardMoney(paidRevenue), `${payments.filter(payment => payment.paid_at).length} payments`, CircleDollarSign, 'indigo', 'settled payments'],
  ] as const
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const endDate = new Date(today)
  endDate.setDate(endDate.getDate() + 30)
  const upcomingPayments = payments.filter(payment => {
    if (payment.paid_at) return false
    const dueDate = new Date(`${payment.due_date}T00:00:00`)
    return dueDate >= today && dueDate <= endDate
  }).slice(0, 6)
  const topEmployees = data.teamMembers.map(member => ({
    ...member,
    earnings: data.distributions.filter(distribution => distribution.employee_id === member.id).reduce((total, distribution) => total + distribution.amount, 0),
  })).filter(member => member.earnings > 0).sort((a, b) => b.earnings - a.earnings).slice(0, 5)
  const topClients = Array.from(projects.reduce((groups, project) => {
    const current = groups.get(project.client_name) || { name: project.client_name, value: 0, projects: 0 }
    current.value += Number(project.project_value || 0)
    current.projects += 1
    groups.set(project.client_name, current)
    return groups
  }, new Map<string, { name: string; value: number; projects: number }>()).values()).sort((a, b) => b.value - a.value).slice(0, 5)
  const recentRows = projects.map(toProjectRow).slice(0, 6)
  return <><PageHeader eyebrow={now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} title={`Good morning, ${userName}`} description="Here's what's happening with your work share today." action={<button className="primary-button" onClick={onNew}><Plus size={17} /> New project</button>} />
    <section className="kpi-grid">{kpis.map(([label, value, growth, Icon, color, note]) => <div className="kpi-card" key={label}><div className={`kpi-icon ${color}`}><Icon size={18} /></div><div className="kpi-label">{label}<span className="kpi-more">•••</span></div><div className="kpi-value">{value}</div><div className="kpi-foot"><span className="positive"><ArrowUpRight size={14} />{growth}</span><span>{note}</span></div></div>)}</section>
    <section className="dashboard-grid"><div className="panel revenue-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><span>Monthly revenue performance · {year}</span></div><button className="select-button">{year} <ChevronDown size={14} /></button></div><div className="chart-legend"><span><i className="legend-dot blue-dot" />Revenue</span><b>{dashboardMoney(totalRevenue)} <small>Live</small></b></div><div className="area-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthlyRevenue} margin={{ top: 12, right: 4, left: -20, bottom: 0 }}><defs><linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.2} /><stop offset="100%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={v => `₹${Number(v) / 1000}k`} /><Tooltip formatter={(value) => [dashboardMoney(Number(value)), 'Revenue']} contentStyle={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--panel)', color: 'var(--text)' }} /><Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2.5} fill="url(#revenueGradient)" /></AreaChart></ResponsiveContainer></div></div>
      <div className="panel department-panel"><div className="panel-heading"><div><h2>Department earnings</h2><span>Distribution across teams</span></div><button className="more-button"><MoreHorizontal size={18} /></button></div><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={departmentData} innerRadius={63} outerRadius={88} paddingAngle={3} dataKey="value" stroke="none">{departmentData.map(d => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip formatter={(value) => [`${value}%`, 'Share']} /></PieChart></ResponsiveContainer><div className="donut-center"><b>{dashboardMoney(totalRevenue)}</b><span>Total pool</span></div></div><div className="department-list">{departmentData.map(d => <div key={d.name}><span><i style={{ background: d.color }} />{d.name}</span><b>{d.amount} <small>{d.value.toFixed(1)}%</small></b></div>)}</div></div></section>
    <section className="bottom-grid"><div className="panel projects-panel"><div className="panel-heading"><div><h2>Recent projects</h2><span>Latest work share activity</span></div><button className="text-button">View all <ArrowUpRight size={15} /></button></div><ProjectTable compact rows={recentRows} /></div><div className="panel payments-panel"><div className="panel-heading"><div><h2>Upcoming payments</h2><span>Next 30 days</span></div><CalendarDays size={18} className="muted-icon" /></div><div className="payment-list">{upcomingPayments.length ? upcomingPayments.map(payment => { const project = projects.find(item => item.id === payment.project_id); const initials = (project?.client_name || 'P').split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase(); return <div className="payment" key={payment.id}><div className="company-avatar orange">{initials}</div><div className="payment-info"><b>{payment.description}</b><span>{project?.project_name || 'Project payment'}</span></div><div className="payment-amount"><b>{dashboardMoney(payment.amount)}</b><span><CalendarDays size={11} />{new Date(`${payment.due_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div></div> }) : <span className="section-title">No upcoming payments</span>}</div><button className="full-button">View payment schedule <ArrowUpRight size={15} /></button></div></section>
    <section className="bottom-grid"><div className="panel"><div className="panel-heading"><div><h2>Top employees</h2><span>Highest project distributions</span></div><UsersRound size={18} className="muted-icon" /></div><div className="payment-list">{topEmployees.length ? topEmployees.map((member, index) => <div className="payment" key={member.id}><div className={`company-avatar ${['violet', 'blue', 'teal', 'orange'][index % 4]}`}>{member.full_name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}</div><div className="payment-info"><b>{member.full_name}</b><span>{member.role}</span></div><div className="payment-amount"><b>{dashboardMoney(member.earnings)}</b><span>{member.active ? 'Active' : 'Inactive'}</span></div></div>) : <span className="section-title">No employee distributions</span>}</div></div><div className="panel"><div className="panel-heading"><div><h2>Top clients</h2><span>Highest project value</span></div><BriefcaseBusiness size={18} className="muted-icon" /></div><div className="payment-list">{topClients.length ? topClients.map((client, index) => <div className="payment" key={client.name}><div className={`company-avatar ${['blue', 'violet', 'teal', 'orange'][index % 4]}`}>{client.name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}</div><div className="payment-info"><b>{client.name}</b><span>{client.projects} project{client.projects === 1 ? '' : 's'}</span></div><div className="payment-amount"><b>{dashboardMoney(client.value)}</b><span>Project value</span></div></div>) : <span className="section-title">No client data</span>}</div></div></section>
  </>
}

function ProjectTable({ compact = false, rows, onDelete, onEdit, onDuplicate }: { compact?: boolean; rows: ReturnType<typeof toProjectRow>[]; onDelete?: (id: string) => Promise<void>; onEdit?: (id: string) => void; onDuplicate?: (id: string) => Promise<void> }) {
  return <div className="table-scroll"><table><thead><tr><th>Project</th><th>Client</th><th>Amount</th><th>Distribution</th><th>Status</th>{!compact && <th>Actions</th>}</tr></thead><tbody>{rows.map(p => { const distributionTotal = p.company + p.sales + p.technical + p.video + p.referral || 1; const distribution = [p.company, p.sales, p.technical + p.video + p.referral]; return <tr key={p.id}><td><div className="project-cell"><div className={`company-avatar ${p.tone}`}>{p.initials}</div><div><b>{p.project}</b><span>{p.code} · {p.type}</span></div></div></td><td>{p.client}</td><td><b>{money(p.amount)}</b></td><td><div className="mini-distribution"><i style={{ width: `${distribution[0] / distributionTotal * 100}%` }} /><i style={{ width: `${distribution[1] / distributionTotal * 100}%` }} /><i style={{ width: `${distribution[2] / distributionTotal * 100}%` }} /></div><span>{distribution.map(value => `${(value / distributionTotal * 100).toFixed(0)}%`).join(' · ')}</span></td><td><span className={`status ${p.status.toLowerCase().replace(' ', '-')}`}><i />{p.status}</span></td>{!compact && <td><div style={{ display: 'flex', gap: 2 }}><button className="row-action" onClick={() => onEdit?.(p.id)} aria-label={`Edit ${p.project}`}><Pencil size={15} /></button><button className="row-action" onClick={() => { if (onDuplicate && window.confirm(`Duplicate ${p.project}?`)) void onDuplicate(p.id) }} aria-label={`Duplicate ${p.project}`}><Copy size={15} /></button><button className="row-action" onClick={() => { if (onDelete && window.confirm(`Delete ${p.project}? This cannot be undone.`)) void onDelete(p.id) }} aria-label={`Delete ${p.project}`}><X size={15} /></button></div></td>}</tr> })}</tbody></table></div>
}

function projectToInput(project: Project): ProjectInput {
  return { clientName: project.client_name, companyName: project.company_name || '', contactNumber: project.contact_number || '', email: project.email || '', projectName: project.project_name, projectValue: Number(project.project_value), projectDate: project.project_date, projectTypes: project.project_types || [], referralEnabled: project.referral_enabled, referralPersonName: project.referral_person_name || '', referralType: project.referral_type || 'external', referralPercent: Number(project.referral_percent || 0), videoEnabled: project.video_enabled, videoCost: Number(project.video_cost || 0) }
}

function exportProjects(rows: ReturnType<typeof toProjectRow>[], format: 'csv' | 'xlsx' | 'pdf') {
  if (format === 'xlsx') {
    const sheet = XLSX.utils.json_to_sheet(rows.map(row => ({ Project: row.project, Code: row.code, Client: row.client, Type: row.type, Amount: row.amount, Date: row.date, Status: row.status })))
    const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, 'Projects'); XLSX.writeFile(book, 'advantrix-projects.xlsx')
  } else if (format === 'csv') {
    const headers = ['Project', 'Code', 'Client', 'Type', 'Amount', 'Date', 'Status']
    const csv = [headers, ...rows.map(row => [row.project, row.code, row.client, row.type, row.amount, row.date, row.status])].map(line => line.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n')
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = 'advantrix-projects.csv'; link.click(); window.setTimeout(() => URL.revokeObjectURL(link.href), 0)
  } else {
    const content = rows.map(row => `<tr><td>${escapeReportHtml(row.code)}</td><td>${escapeReportHtml(row.project)}</td><td>${escapeReportHtml(row.client)}</td><td>${escapeReportHtml(money(row.amount))}</td><td>${escapeReportHtml(row.date)}</td><td>${escapeReportHtml(row.status)}</td></tr>`).join('')
    const printWindow = window.open('', '_blank')
    if (printWindow) {
      printWindow.document.write(`<html><head><title>Advantrix Projects</title><style>body{font-family:Arial;padding:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;text-align:left}</style></head><body><h1>Projects</h1><table><thead><tr><th>Code</th><th>Project</th><th>Client</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead><tbody>${content}</tbody></table></body></html>`)
      printWindow.document.close()
      printWindow.focus()
      printWindow.print()
    }
  }
}

function ProjectEditor({ project, onSaved, onCancel }: { project: Project; onSaved: (project: Project) => void; onCancel: () => void }) {
  const [input, setInput] = useState<ProjectInput>(() => projectToInput(project)); const [status, setStatus] = useState<ProjectStatus>(project.status); const [saving, setSaving] = useState(false); const [error, setError] = useState('')
  const [distributionRows, setDistributionRows] = useState<Array<{ employee_id: string | null; recipient_type: 'Employee' | 'Company' | 'Video Production' | 'Referral' | 'Other'; recipient_name: string; department_id: string | null; amount: number; notes: string | null }>>([])
  useEffect(() => { void listProjectDistributions(project.id).then(rows => setDistributionRows(rows.map(row => ({ employee_id: row.employee_id, recipient_type: row.recipient_type, recipient_name: row.recipient_name || '', department_id: row.department_id || null, amount: Number(row.amount), notes: row.notes || null })))).catch(reason => setError(reason instanceof Error ? reason.message : 'Unable to load distributions.')) }, [project.id])
  const set = (key: keyof ProjectInput, value: string | number | boolean) => setInput(current => ({ ...current, [key]: value }))
  const save = async () => { if (!window.confirm(`Save changes to ${project.project_name}?`)) return; setSaving(true); setError(''); try { const distributionMode = project.distribution_mode || 'automatic'; const updated = await updateProject(project.id, { ...input, distributionMode, distributionRows: distributionMode === 'manual' ? distributionRows.map(row => ({ employeeId: row.employee_id, recipientType: row.recipient_type, recipientName: row.recipient_name, departmentId: row.department_id, amount: row.amount, notes: row.notes || '' })) : undefined }); if (status !== project.status) await updateProjectStatus(project.id, status); onSaved({ ...updated, status }) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save project.') } finally { setSaving(false) } }
  const distributed = distributionRows.reduce((sum, row) => sum + row.amount, 0)
  return <div className="panel" style={{ marginBottom: 17 }}><div className="section-title"><div><h2>Edit project</h2><span>{project.project_code} · Distribution {money(distributed)} / {money(Number(input.projectValue))}</span></div><button className="icon-button" onClick={onCancel}><X size={17} /></button></div><div className="field-grid"><label>Client name<input value={input.clientName} onChange={e => set('clientName', e.target.value)} /></label><label>Project name<input value={input.projectName} onChange={e => set('projectName', e.target.value)} /></label><label>Project value (₹)<input type="number" value={input.projectValue} onChange={e => set('projectValue', Number(e.target.value))} /></label><label>Project date<input type="date" value={input.projectDate} onChange={e => set('projectDate', e.target.value)} /></label><label>Status<select value={status} onChange={e => setStatus(e.target.value as ProjectStatus)}><option value="draft">Draft</option><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label><label>Email<input type="email" value={input.email} onChange={e => set('email', e.target.value)} /></label></div><div className="table-scroll" style={{ marginTop: 16 }}><table><thead><tr><th>Recipient</th><th>Type</th><th>Amount</th><th /></tr></thead><tbody>{distributionRows.map((row, index) => <tr key={row.employee_id || `${row.recipient_type}-${index}`}><td>{row.recipient_name || row.recipient_type}</td><td>{row.recipient_type}</td><td><input type="number" min="0" value={row.amount} onChange={event => setDistributionRows(current => current.map((value, position) => position === index ? { ...value, amount: Number(event.target.value) || 0 } : value))} /></td><td><button className="row-action" onClick={() => setDistributionRows(current => current.filter((_, position) => position !== index))}><X size={15} /></button></td></tr>)}</tbody></table></div>{error && <div className="error-message">{error}</div>}<div style={{ display: 'flex', gap: 8, marginTop: 16 }}><button className="secondary-button" onClick={onCancel}>Cancel</button><button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save changes'}</button></div></div>
}

function ProjectsPage({ onNew, projects, onChanged, canManage }: { onNew: () => void; projects: Project[]; onChanged: () => Promise<void> | void; canManage: boolean }) {
  const [query, setQuery] = useState(''); const [status, setStatus] = useState('all'); const [page, setPage] = useState(1); const [editing, setEditing] = useState<Project | null>(null); const pageSize = 8
  const rows = projects.map(toProjectRow); const filtered = rows.filter(row => (status === 'all' || row.status.toLowerCase().replace(' ', '_') === status) && `${row.project} ${row.client} ${row.code}`.toLowerCase().includes(query.toLowerCase())); const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize)); const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize)
  useEffect(() => { setPage(1) }, [query, status])
  const onDuplicate = async (id: string) => { await duplicateProject(id); await onChanged() }; const onDelete = async (id: string) => { await deleteProject(id); await onChanged() }
  const editProject = projects.find(project => project.id === editing?.id) || null
  return <><PageHeader eyebrow="Workspace / Projects" title="Projects" description="Track every project, payout, and revenue distribution." action={<button className="primary-button" onClick={onNew}><Plus size={17} /> New project</button>} />{editProject && <ProjectEditor project={editProject} onSaved={async saved => { setEditing(null); await onChanged(); void saved }} onCancel={() => setEditing(null)} />}<div className="toolbar"><div className="search table-search"><Search size={16} /><input placeholder="Search projects..." value={query} onChange={e => setQuery(e.target.value)} /></div><select className="filter-button" value={status} onChange={e => setStatus(e.target.value)}><option value="all">All statuses</option><option value="draft">Draft</option><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select><button className="filter-button" onClick={() => exportProjects(filtered, 'csv')}><Download size={15} /> CSV</button><button className="filter-button" onClick={() => exportProjects(filtered, 'xlsx')}><FileSpreadsheet size={15} /> XLSX</button><button className="filter-button" onClick={() => exportProjects(filtered, 'pdf')}><FileText size={15} /> PDF</button></div><div className="panel all-projects-panel"><ProjectTable rows={pageRows} onEdit={canManage ? id => setEditing(projects.find(project => project.id === id) || null) : undefined} onDuplicate={canManage ? onDuplicate : undefined} onDelete={canManage ? onDelete : undefined} /><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', fontSize: 11, color: 'var(--muted)' }}><span>{filtered.length} project{filtered.length === 1 ? '' : 's'} · Page {page} of {pageCount}</span><div style={{ display: 'flex', gap: 6 }}><button className="secondary-button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button className="secondary-button" disabled={page >= pageCount} onClick={() => setPage(value => value + 1)}>Next</button></div></div></div></>
}

function CalculatorPage({ mode, onBack, onCreated }: { mode: Page; onBack: () => void; onCreated: (project: Project) => void }) {
  const formRef = useRef<HTMLDivElement>(null)
  const [amount, setAmount] = useState(30000); const [referral, setReferral] = useState(true); const [videoEnabled, setVideoEnabled] = useState(false); const [videoCost, setVideoCost] = useState(10000)
  const [distributionMode, setDistributionMode] = useState<'automatic' | 'manual'>('automatic')
  const [manualRows, setManualRows] = useState<Array<{ employeeId: string | null; recipientType: 'Employee' | 'Company' | 'Video Production' | 'Referral' | 'Other'; recipientName: string; departmentId: string | null; amount: number; notes: string }>>([])
  const [employees, setEmployees] = useState<Array<{ id: string; full_name: string; role: string; department_id: string }>>([])
  const [saving, setSaving] = useState(false); const [formError, setFormError] = useState('')
  const allocations = useMemo(() => calculateDistribution({ projectValue: amount, referralEnabled: referral, referralPercent: 10, videoEnabled, videoCost }), [amount, referral, videoEnabled, videoCost])
  useEffect(() => { if (distributionMode === 'manual') void listTeamMembers().then(rows => setEmployees(rows as typeof employees)).catch(error => setFormError(error instanceof Error ? error.message : 'Unable to load employees.')) }, [distributionMode])
  const manualTotal = manualRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
  const saveProject = async () => {
    setFormError('')
    if (amount <= 0) { setFormError('Project value must be greater than zero.'); return }
    if (allocations.error) { setFormError(allocations.error); return }
    setSaving(true)
    try {
      const value = (name: string) => formRef.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value.trim() || ''
      const selectedTypes = Array.from(formRef.current?.querySelectorAll<HTMLButtonElement>('.type-chip.selected') || []).map(button => button.textContent?.replace('✓', '').trim() || '').filter(Boolean)
      if (distributionMode === 'manual' && Math.abs(manualTotal - amount) > 0.01) { setFormError(`Manual distribution must equal ${money(amount)}. Current total: ${money(manualTotal)}.`); return }
      const referralType = referral ? normalizeReferralType(value('referralType')) : null
      const project = await createProject({ clientName: value('clientName'), companyName: value('companyName'), contactNumber: value('contactNumber'), email: value('email'), projectName: value('projectName'), projectValue: amount, projectDate: value('projectDate') || new Date().toISOString().slice(0, 10), projectTypes: selectedTypes, referralEnabled: referral, referralPersonName: value('referralPersonName'), referralType: referralType || undefined, referralPercent: 10, videoEnabled, videoCost, distributionMode, distributionRows: manualRows })
      onCreated(project)
    } catch (error) { setFormError(error instanceof Error ? error.message : 'Unable to create project.') } finally { setSaving(false) }
  }
  return <><PageHeader eyebrow={mode === 'New Project' ? 'Workspace / New project' : 'Workspace / Calculator'} title={mode === 'New Project' ? 'Create a new project' : 'Live calculator'} description={mode === 'New Project' ? 'Set up a project and preview the revenue split before saving.' : 'Model project distributions instantly with the rules that power Advantrix.'} action={mode === 'New Project' ? <button className="secondary-button" onClick={onBack}>Save as draft</button> : undefined} /><div className="calculator-layout"><div className="panel form-panel" ref={formRef}><div className="form-section"><div className="section-title"><div><h2>Project details</h2><span>Core information about this engagement</span></div><span className="step">01</span></div><div className="field-grid"><label>Client name<input name="clientName" placeholder="e.g. Northstar Labs" /></label><label>Company name<input name="companyName" placeholder="e.g. Northstar Labs Pvt. Ltd." /></label><label>Contact number<input name="contactNumber" placeholder="+91 98765 43210" /></label><label>Email address<input name="email" placeholder="hello@company.com" type="email" /></label><label className="wide">Project name<input name="projectName" placeholder="e.g. E-commerce platform redesign" /></label><label>Project value (₹)<div className="money-input"><span>₹</span><input value={amount} onChange={e => setAmount(Number(e.target.value) || 0)} /></div></label><label>Project date<input name="projectDate" type="date" defaultValue="2024-07-30" /></label></div></div><div className="form-section"><div className="section-title"><div><h2>Project type</h2><span>Select all services included in this project</span></div></div><div className="type-chips">{['Website Development', 'Web Application', 'Mobile App', 'Branding', 'UI/UX', 'SEO', 'Digital Marketing', 'Video Production'].map((type, i) => { const selected = i < 2 || (type === 'Video Production' && videoEnabled); return <button className={`type-chip ${selected ? 'selected' : ''}`} key={type} onClick={() => type === 'Video Production' && setVideoEnabled(!videoEnabled)}><span>{selected ? '✓' : '+'}</span>{type}</button> })}</div></div><div className="form-section"><div className="section-title"><div><h2>Distribution mode</h2><span>Switch between workspace rules and explicit allocation rows</span></div><div style={{ display: 'flex', gap: 6 }}><button className={distributionMode === 'automatic' ? 'primary-button' : 'filter-button'} onClick={() => setDistributionMode('automatic')}>Automatic</button><button className={distributionMode === 'manual' ? 'primary-button' : 'filter-button'} onClick={() => setDistributionMode('manual')}>Manual</button></div></div>{distributionMode === 'manual' && <><div className="table-scroll"><table><thead><tr><th>Recipient</th><th>Type</th><th>Amount</th><th>Notes</th><th /></tr></thead><tbody>{manualRows.map((row, index) => <tr key={index}><td><select className="filter-button" value={row.employeeId || ''} onChange={event => { const employee = employees.find(item => item.id === event.target.value); setManualRows(current => current.map((value, position) => position === index ? { ...value, employeeId: event.target.value || null, recipientName: employee?.full_name || value.recipientName, departmentId: employee?.department_id || null } : value)) }}><option value="">Select employee</option>{employees.filter(employee => !manualRows.some((value, position) => position !== index && value.employeeId === employee.id)).map(employee => <option key={employee.id} value={employee.id}>{employee.full_name} · {employee.role}</option>)}</select></td><td><select className="filter-button" value={row.recipientType} onChange={event => setManualRows(current => current.map((value, position) => position === index ? { ...value, recipientType: event.target.value as typeof row.recipientType, employeeId: event.target.value === 'Employee' ? value.employeeId : null } : value))}><option>Employee</option><option>Company</option><option>Video Production</option><option>Referral</option><option>Other</option></select></td><td><input type="number" min="0" value={row.amount} onChange={event => setManualRows(current => current.map((value, position) => position === index ? { ...value, amount: Number(event.target.value) || 0 } : value))} /></td><td><input value={row.notes} onChange={event => setManualRows(current => current.map((value, position) => position === index ? { ...value, notes: event.target.value } : value))} /></td><td><button className="row-action" onClick={() => setManualRows(current => current.filter((_, position) => position !== index))}><X size={15} /></button></td></tr>)}</tbody></table></div><button className="secondary-button" onClick={() => setManualRows(current => [...current, { employeeId: null, recipientType: 'Employee', recipientName: '', departmentId: null, amount: 0, notes: '' }])}><Plus size={15} /> Add allocation</button><div className="total-check"><span>Total distributed</span><b>{money(manualTotal)} · Remaining {money(amount - manualTotal)}</b></div></>}</div><div className="form-section"><div className="section-title"><div><h2>Referral project?</h2><span>Split commission equally from sales and technical</span></div><button className={`toggle ${referral ? 'on' : ''}`} onClick={() => setReferral(!referral)}><i /></button></div>{referral && <div className="referral-fields">  <label>Referral person name<input name="referralPersonName" placeholder="e.g. Priya Mehta" /></label><label>Referral type<select name="referralType" defaultValue="External"><option>External</option><option>Internal</option></select></label><label>Commission<input value="10%" readOnly /></label></div>}</div><div className="form-section"><div className="section-title"><div><h2>Video production</h2><span>Deduct production costs from technical allocation</span></div><span className="soft-badge">Optional</span></div><div className="video-row"><label>Video production cost (₹)<div className="money-input"><span>₹</span><input value={videoCost} onChange={e => setVideoCost(Number(e.target.value) || 0)} /></div></label><div className="video-hint"><Zap size={16} /><span>{videoEnabled ? <>Video Production is selected above<br /><b>Max available: {money(allocations.technicalAllocation)}</b></> : <>Select Video Production to apply this cost<br /><b>Max available: {money(allocations.technicalAllocation)}</b></>}</span></div></div>{formError && <div className="error-message">{formError}</div>}</div></div><div className="panel preview-panel"><div className="preview-head"><div><div className="eyebrow">Live preview</div><h2>Revenue distribution</h2></div><span className="live-dot"><i />Live</span></div><div className="preview-total"><span>Invoice total</span><b>{money(amount)}</b></div><div className="allocation-list">{distributionMode === 'manual' ? <><Allocation name="Net distributed" amount={manualTotal} percent={amount ? Math.min(100, manualTotal / amount * 100) : 0} color="teal" /><Allocation name="Remaining" amount={Math.max(0, amount - manualTotal)} percent={amount ? Math.max(0, (amount - manualTotal) / amount * 100) : 0} color="orange" /></> : <><Allocation name="Company" amount={allocations.company} percent={10} color="blue" /><Allocation name="Sales team" amount={allocations.sales} percent={referral ? 25 : 30} color="violet" /><Allocation name="Technical team" amount={allocations.technical} percent={referral ? 55 : 60} color="teal" /><Allocation name="Video team" amount={allocations.video} percent={amount ? Math.round(allocations.video / amount * 100) : 0} color="orange" /><Allocation name="Referral partner" amount={allocations.referral} percent={referral ? 10 : 0} color="pink" /></>}</div><div className="total-check"><span><ShieldCheck size={15} />Total distribution</span><b>{money(distributionMode === 'manual' ? manualTotal : allocations.total)}</b></div><button className="primary-button wide-button" onClick={() => void saveProject()} disabled={saving}><PackagePlus size={17} />{saving ? 'Saving…' : 'Create project'}</button><p className="preview-note">Shares are calculated using your workspace rules.<br />You can edit these in Settings.</p></div></div></>
}

function Allocation({ name, amount, percent, color }: { name: string; amount: number; percent: number; color: string }) { return <div className="allocation"><div className="allocation-top"><span><i className={`allocation-dot ${color}`} />{name}</span><b>{money(amount)}</b></div><div className="progress-track"><div className={`progress-fill ${color}`} style={{ width: `${percent}%` }} /></div><small>{percent}% share</small></div> }

function ImportDataPage({ onImported }: { onImported: (projects: Project[]) => void }) {
  const auth = useAuth()
  const [rows, setRows] = useState<ProjectInput[]>([])
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [duplicates, setDuplicates] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [employeePaymentsFile, setEmployeePaymentsFile] = useState(false)
  const [fileHash, setFileHash] = useState('')
  const [duplicateFile, setDuplicateFile] = useState<ImportHistoryRecord | null>(null)
  const [forceImport, setForceImport] = useState(false)
  const [history, setHistory] = useState<ImportHistoryRecord[]>([])
  const requiredColumns = ['clientName', 'projectName', 'projectValue', 'projectDate']
  const refreshHistory = () => listImportHistory().then(setHistory).catch(reason => setError(reason instanceof Error ? reason.message : 'Unable to load import history.'))
  useEffect(() => { void refreshHistory() }, [])

  const normalizeRow = (row: Record<string, unknown>): ProjectInput => ({
    clientName: String(row.clientName ?? row.client_name ?? row.client ?? '').trim(),
    companyName: String(row.companyName ?? row.company_name ?? '').trim(),
    contactNumber: String(row.contactNumber ?? row.contact_number ?? '').trim(),
    email: String(row.email ?? '').trim(),
    projectName: String(row.projectName ?? row.project_name ?? row.project ?? '').trim(),
    projectValue: Number(row.projectValue ?? row.project_value ?? row.amount ?? 0),
    projectDate: String(row.projectDate ?? row.project_date ?? row.date ?? '').slice(0, 10),
    projectTypes: String(row.projectTypes ?? row.project_types ?? row.type ?? '').split(',').map(value => value.trim()).filter(Boolean),
    referralEnabled: false,
    referralPercent: 0,
    videoEnabled: false,
    videoCost: 0,
  })

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setFileName(file.name); setRows([]); setDuplicates([]); setError(''); setDuplicateFile(null); setForceImport(false)
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const hash = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')
    setFileHash(hash)
    try { setDuplicateFile(await findImportByHash(hash)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to check import history.'); return }
    if (file.name.toLowerCase() === 'the advantrix - employee payments.csv') {
      setEmployeePaymentsFile(true)
      return
    }
    setEmployeePaymentsFile(false)
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      if (!sheet) throw new Error('The selected file does not contain a worksheet.')
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
      if (!rawRows.length) throw new Error('The selected file has no records.')
      const headers = Object.keys(rawRows[0]).map(header => header.trim())
      const missing = requiredColumns.filter(column => !headers.includes(column) && !headers.includes(column.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)))
      if (missing.length) throw new Error(`Missing required columns: ${missing.join(', ')}`)
      const parsed = rawRows.map(normalizeRow)
      const invalid = parsed.findIndex(row => !row.clientName || !row.projectName || row.projectValue <= 0 || !row.projectDate)
      if (invalid >= 0) throw new Error(`Row ${invalid + 2} has an empty required field or invalid project value.`)
      const seen = new Set<string>()
      const duplicateRows = parsed.map(row => `${row.clientName} / ${row.projectName}`).filter(key => seen.has(key) || (seen.add(key), false))
      setDuplicates(duplicateRows)
      setRows(parsed)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to read the selected file.')
    }
  }

  const importRows = async () => {
    if (employeePaymentsFile) {
      if (!auth.session?.user.id) { setError('You must be signed in to import records.'); return }
      setSaving(true); setError('')
      try {
        const result = await importEmployeePayments({
          filename: fileName,
          importedBy: auth.session.user.id,
          projectDate: new Date().toISOString().slice(0, 10),
          fileHash,
          forceImport,
        })
        onImported(result.projects)
        void refreshHistory()
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Unable to import records.')
      } finally {
        setSaving(false)
      }
      return
    }
    if (!rows.length || duplicates.length) return
    setSaving(true); setError('')
    try {
      const existing = await listProjects()
      const existingKeys = new Set(existing.map(project => `${project.client_name.trim().toLowerCase()}::${project.project_name.trim().toLowerCase()}`))
      const newRows = rows.filter(row => !existingKeys.has(`${row.clientName.trim().toLowerCase()}::${row.projectName.trim().toLowerCase()}`))
      const skipped = rows.length - newRows.length
      if (!newRows.length) throw new Error('All preview rows already exist as projects. Use Force import only to record a new attempt; duplicate projects remain blocked.')
      const imported = await createProjects(newRows)
      if (auth.session?.user.id && fileHash) await recordImportHistory({ filename: fileName, importedBy: auth.session.user.id, fileHash, forceImport, rowsImported: imported.length, rowsSkipped: skipped, rowsFailed: 0, createdProjectIds: imported.map(project => project.id), errors: skipped ? ['Duplicate project rows were skipped.'] : [] })
      onImported(imported)
      void refreshHistory()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to import records.') } finally { setSaving(false) }
  }

  return <><PageHeader eyebrow="Workspace / Import data" title="Import data" description="Upload real project data when your workspace is ready." /><div className="placeholder-grid"><div className="panel form-panel"><div className="form-section"><div className="section-title"><div><h2>Upload CSV or XLSX</h2><span>Required columns: clientName, projectName, projectValue, projectDate</span></div><span className="soft-badge">Preview first</span></div><label className="file-drop"><FileSpreadsheet size={22} /><span>{fileName || 'Choose a CSV or XLSX file'}</span><small>SHA-256 hashing prevents duplicate imports.</small><input type="file" accept=".csv,.xlsx,.xls" onChange={event => void handleFile(event)} /></label>{error && <div className="error-message">{error}</div>}{duplicateFile && <div className="error-message">This exact file was already imported on {new Date(duplicateFile.import_date).toLocaleString()}. <label style={{ display: 'inline-flex', gap: 6, marginLeft: 8 }}><input type="checkbox" checked={forceImport} onChange={event => setForceImport(event.target.checked)} /> Force import</label></div>}{duplicates.length > 0 && <div className="error-message">Duplicate rows skipped: {duplicates.join(', ')}.</div>}</div>{employeePaymentsFile ? <div className="form-section"><div className="section-title"><div><h2>Employee Payments preview</h2><span>2 valid projects, 4 normalized employees, 1 pending review row</span></div><button className="primary-button" disabled={saving || (!!duplicateFile && !forceImport)} onClick={() => void importRows()}>{saving ? 'Importing…' : 'Confirm import'}</button></div><div className="table-scroll"><table><thead><tr><th>Project</th><th>Value</th><th>Company</th><th>Employee earnings</th><th>Status</th></tr></thead><tbody><tr><td>Star Glass Logo creation</td><td>{money(3000)}</td><td>{money(500)}</td><td>{money(2500)}</td><td>Valid</td></tr><tr><td>Star Glass Website</td><td>{money(15000)}</td><td>{money(1500)}</td><td>{money(13500)}</td><td>Valid</td></tr><tr><td>Ai video And Web integration</td><td>{money(30000)}</td><td>—</td><td>—</td><td>Skipped / Pending Review</td></tr></tbody></table></div></div> : rows.length > 0 && <div className="form-section"><div className="section-title"><div><h2>Import preview</h2><span>{rows.length} valid records ready for review</span></div><button className="primary-button" disabled={saving || duplicates.length > 0 || (!!duplicateFile && !forceImport)} onClick={() => void importRows()}>{saving ? 'Importing…' : 'Confirm import'}</button></div><div className="table-scroll"><table><thead><tr><th>Client</th><th>Project</th><th>Value</th><th>Date</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.clientName}-${row.projectName}-${index}`}><td>{row.clientName}</td><td>{row.projectName}</td><td>{money(row.projectValue)}</td><td>{row.projectDate}</td></tr>)}</tbody></table></div></div>}<div className="form-section"><div className="section-title"><div><h2>Import history</h2><span>Completed and rolled-back imports</span></div></div><div className="table-scroll"><table><thead><tr><th>File</th><th>Status</th><th>Imported</th><th>Skipped</th><th>Action</th></tr></thead><tbody>{history.length ? history.map(item => <tr key={item.id}><td>{item.filename}</td><td>{item.status}</td><td>{item.rows_imported}</td><td>{item.rows_skipped + item.rows_failed}</td><td>{item.status !== 'rolled_back' && <button className="filter-button" onClick={async () => { if (!window.confirm('Rollback this import?')) return; try { await rollbackImport(item.id); void refreshHistory() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to rollback import.') } }}>Rollback</button>}</td></tr>) : <tr><td colSpan={5}>No imports yet.</td></tr>}</tbody></table></div></div></div><div className="panel insight-card"><FileSpreadsheet size={20} /><h3>Safe import workflow</h3><b>{employeePaymentsFile ? '2 records ready' : rows.length ? `${rows.length} records ready` : 'No file selected'}</b><p>Files are hashed, duplicate imports are blocked, row outcomes are recorded, and rollback removes records created by an import.</p></div></div></>
}

interface TeamMemberRecord extends TeamMemberInput {
  id: string
  active: boolean
  earnings: number
}

function TeamManagementPage({ projects }: { projects: Project[] }) {
  const [members, setMembers] = useState<TeamMemberRecord[]>([]); const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]); const [assignments, setAssignments] = useState<Record<string, string[]>>({}); const [editing, setEditing] = useState<string | null>(null); const [form, setForm] = useState<TeamMemberInput>({ fullName: '', email: '', departmentId: '', role: 'member' }); const [assignProject, setAssignProject] = useState(''); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  const load = async () => { try { const [nextMembers, nextDepartments, nextAssignments] = await Promise.all([listTeamMembers(), listDepartments(), listProjectAssignments()]); setMembers(nextMembers as TeamMemberRecord[]); setDepartments(nextDepartments as { id: string; name: string }[]); const grouped: Record<string, string[]> = {}; (nextAssignments as { project_id: string; team_member_id: string }[]).forEach(row => { grouped[row.project_id] = [...(grouped[row.project_id] || []), row.team_member_id] }); setAssignments(grouped) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load team.') } }
  useEffect(() => { void load() }, [])
  const startEdit = (member: TeamMemberRecord) => { setEditing(member.id); setForm({ fullName: member.fullName || (member as TeamMemberRecord & { full_name?: string }).full_name || '', email: member.email, departmentId: member.departmentId || (member as TeamMemberRecord & { department_id?: string }).department_id || '', role: member.role }) }
  const save = async () => { if (!form.fullName.trim() || !form.email.trim() || !form.departmentId) { setError('Name, email, and department are required.'); return } setSaving(true); setError(''); try { if (editing) await updateTeamMember(editing, form); else await createTeamMember(form); setEditing(null); setForm({ fullName: '', email: '', departmentId: departments[0]?.id || '', role: 'member' }); await load() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save team member.') } finally { setSaving(false) } }
  const remove = async (member: TeamMemberRecord) => { if (!window.confirm(`Delete ${member.fullName}? This cannot be undone.`)) return; try { await deleteTeamMember(member.id); await load() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to delete team member.') } }
  const assign = async (memberId: string) => { if (!assignProject) return; try { await assignTeamMember(assignProject, memberId); await load(); setAssignProject('') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to assign team member.') } }
  const unassign = async (projectId: string, memberId: string) => { try { await unassignTeamMember(projectId, memberId); await load() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to remove assignment.') } }
  return <><PageHeader eyebrow="Workspace / Team management" title="Team management" description="Manage people, project assignments, and earnings from Supabase." action={<button className="primary-button" onClick={() => { setEditing(null); setForm({ fullName: '', email: '', departmentId: departments[0]?.id || '', role: 'member' }) }}><Plus size={17} /> Add team member</button>} /><div className="placeholder-grid"><div className="panel"><div className="section-title"><div><h2>Team members</h2><span>{members.filter(member => member.active).length} active members</span></div></div>{error && <div className="error-message">{error}</div>}<div className="table-scroll"><table><thead><tr><th>Name</th><th>Department</th><th>Role</th><th>Earnings</th><th>Actions</th></tr></thead><tbody>{members.map(member => <tr key={member.id}><td><b>{member.fullName || (member as TeamMemberRecord & { full_name?: string }).full_name}</b><span style={{ display: 'block', fontSize: 10 }}>{member.email}</span></td><td>{departments.find(department => department.id === (member.departmentId || (member as TeamMemberRecord & { department_id?: string }).department_id))?.name || '—'}</td><td>{member.role}</td><td><b>{money(member.earnings)}</b></td><td><button className="row-action" onClick={() => startEdit(member)}><Pencil size={15} /></button><button className="row-action" onClick={() => void remove(member)}><X size={15} /></button></td></tr>)}</tbody></table></div>{members.length === 0 && <p style={{ color: 'var(--muted)', fontSize: 12 }}>No team members yet.</p>}<div className="form-section" style={{ padding: '22px 0 0', marginTop: 16 }}><div className="section-title"><div><h2>{editing ? 'Edit member' : 'Add member'}</h2><span>Changes are saved directly to Supabase.</span></div></div><div className="field-grid"><label>Full name<input value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></label><label>Email<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label>Department<select value={form.departmentId} onChange={e => setForm({ ...form, departmentId: e.target.value })}><option value="">Choose department</option>{departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label><label>Role<select value={form.role || 'member'} onChange={e => setForm({ ...form, role: e.target.value })}><option>member</option><option>manager</option><option>admin</option></select></label></div><div style={{ display: 'flex', gap: 8, marginTop: 14 }}><button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add member'}</button>{editing && <button className="secondary-button" onClick={() => setEditing(null)}>Cancel</button>}</div></div></div><div className="panel insight-card"><UsersRound size={20} /><h3>Project assignments</h3><p>Assign active team members to projects. Assigned work remains linked to the project record.</p><select className="filter-button" value={assignProject} onChange={e => setAssignProject(e.target.value)}><option value="">Choose a project</option>{projects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select>{assignProject && <div style={{ marginTop: 14 }}>{members.filter(member => member.active).map(member => <button key={member.id} className="secondary-button" style={{ display: 'flex', width: '100%', marginTop: 7, justifyContent: 'space-between' }} onClick={() => assignments[assignProject]?.includes(member.id) ? void unassign(assignProject, member.id) : void assign(member.id)}><span>{member.fullName || (member as TeamMemberRecord & { full_name?: string }).full_name}</span><span>{assignments[assignProject]?.includes(member.id) ? 'Assigned · Remove' : 'Assign'}</span></button>)}</div>}</div></div></>
}

interface PaymentRecord extends PaymentInput {
  id: string
  project_id: string
  due_date: string
  paid_at: string | null
  payment_type: 'advance' | 'partial' | 'final'
  projects?: { project_code: string; project_name: string; client_name: string; project_value: number }
}

function PaymentsPage({ projects, onRefresh }: { projects: Project[]; onRefresh: () => Promise<void> | void }) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]); const [form, setForm] = useState<PaymentInput>({ projectId: '', description: '', amount: 0, dueDate: new Date().toISOString().slice(0, 10), paymentType: 'advance' }); const [editing, setEditing] = useState<string | null>(null); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  const load = async () => { try { setPayments(await listPayments() as PaymentRecord[]) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load payments.') } }
  useEffect(() => { void load(); if (!form.projectId && projects[0]) setForm(current => ({ ...current, projectId: projects[0].id })) }, [projects])
  const total = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0); const paid = payments.filter(payment => payment.paid_at).reduce((sum, payment) => sum + Number(payment.amount || 0), 0); const pending = Math.max(0, projects.reduce((sum, project) => sum + Number(project.project_value || 0), 0) - paid)
  const save = async () => { if (!form.projectId || !form.description.trim() || form.amount <= 0) { setError('Project, description, and a positive amount are required.'); return } setSaving(true); setError(''); try { if (editing) await updatePayment(editing, form); else await createPayment(form); setEditing(null); setForm(current => ({ ...current, description: '', amount: 0 })); await load(); await onRefresh() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save payment.') } finally { setSaving(false) } }
  const togglePaid = async (payment: PaymentRecord) => { try { await markPaymentPaid(payment.id, !payment.paid_at); await load(); await onRefresh() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to update payment.') } }
  const remove = async (payment: PaymentRecord) => { if (!window.confirm(`Delete ${payment.description}?`)) return; try { await deletePayment(payment.id); await load(); await onRefresh() } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to delete payment.') } }
  return <><PageHeader eyebrow="Workspace / Payments" title="Payments" description="Track payment history, advances, partial invoices, and final balances." /><section className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}><div className="kpi-card"><div className="kpi-label">Recorded payments</div><div className="kpi-value">{money(total)}</div><div className="kpi-foot">All payment records</div></div><div className="kpi-card"><div className="kpi-label">Paid</div><div className="kpi-value">{money(paid)}</div><div className="kpi-foot">Settled payments</div></div><div className="kpi-card"><div className="kpi-label">Pending balance</div><div className="kpi-value">{money(pending)}</div><div className="kpi-foot">Across project values</div></div></section><div className="placeholder-grid"><div className="panel"><div className="section-title"><div><h2>Payment history</h2><span>{payments.length} records from Supabase</span></div></div>{error && <div className="error-message">{error}</div>}<div className="table-scroll"><table><thead><tr><th>Project</th><th>Type</th><th>Amount</th><th>Due</th><th>Status</th><th>Actions</th></tr></thead><tbody>{payments.map(payment => <tr key={payment.id}><td>{payment.projects?.project_name || payment.projectId || '—'}<span style={{ display: 'block', fontSize: 10 }}>{payment.description}</span></td><td>{payment.payment_type}</td><td><b>{money(Number(payment.amount))}</b></td><td>{payment.dueDate || (payment as PaymentRecord & { due_date?: string }).due_date}</td><td><span className={`status ${payment.paid_at ? 'completed' : 'pending'}`}><i />{payment.paid_at ? 'Paid' : 'Pending'}</span></td><td><button className="secondary-button" onClick={() => { setEditing(payment.id); setForm({ projectId: payment.project_id || payment.projectId, description: payment.description, amount: Number(payment.amount), dueDate: payment.due_date || payment.dueDate, paymentType: payment.payment_type }) }}>Edit</button><button className="secondary-button" onClick={() => void togglePaid(payment)}>{payment.paid_at ? 'Mark pending' : 'Mark paid'}</button><button className="row-action" onClick={() => void remove(payment)}><X size={15} /></button></td></tr>)}</tbody></table></div>{payments.length === 0 && <p style={{ color: 'var(--muted)', fontSize: 12 }}>No payments recorded yet.</p>}</div><div className="panel form-panel"><div className="form-section"><div className="section-title"><div><h2>{editing ? 'Edit payment' : 'Record payment'}</h2><span>Create an advance, partial, or final payment.</span></div></div><div className="field-grid"><label>Project<select value={form.projectId} onChange={e => setForm({ ...form, projectId: e.target.value })}><option value="">Choose project</option>{projects.map(project => <option key={project.id} value={project.id}>{project.project_name}</option>)}</select></label><label>Payment type<select value={form.paymentType} onChange={e => setForm({ ...form, paymentType: e.target.value as PaymentInput['paymentType'] })}><option value="advance">Advance</option><option value="partial">Partial</option><option value="final">Final</option></select></label><label>Description<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Invoice or milestone" /></label><label>Amount (₹)<input type="number" value={form.amount || ''} onChange={e => setForm({ ...form, amount: Number(e.target.value) || 0 })} /></label><label>Due date<input type="date" value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })} /></label></div><button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : editing ? 'Save payment' : 'Create payment'}</button>{editing && <button className="secondary-button" onClick={() => { setEditing(null); setForm(current => ({ ...current, description: '', amount: 0 })) }}>Cancel</button>}</div></div></div></>
}

function SettingsPage() {
  const [id, setId] = useState<string>(); const [values, setValues] = useState({ company_percent: 10, sales_percent: 30, technical_percent: 60, referral_percent: 10, currency: 'INR', tax_percent: 0, company_logo_url: '' }); const [error, setError] = useState(''); const [saving, setSaving] = useState(false); const [loaded, setLoaded] = useState(false)
  useEffect(() => { void getWorkspaceSettings().then(settings => { if (settings) { setId(settings.id); setValues(current => ({ ...current, ...settings, company_logo_url: settings.company_logo_url || '' })) }; setLoaded(true) }).catch(reason => { setError(reason instanceof Error ? reason.message : 'Unable to load settings.') }) }, [])
  const save = async () => { if (values.company_percent + values.sales_percent + values.technical_percent !== 100) { setError('Company, sales, and technical percentages must total 100.'); return } setSaving(true); setError(''); try { const saved = await saveWorkspaceSettings(values, id); setId(saved.id); setValues(current => ({ ...current, ...saved })) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save settings.') } finally { setSaving(false) } }
  const reset = async () => { if (!id || !window.confirm('Delete workspace settings?')) return; try { await deleteWorkspaceSettings(id); setId(undefined); setValues({ company_percent: 10, sales_percent: 30, technical_percent: 60, referral_percent: 10, currency: 'INR', tax_percent: 0, company_logo_url: '' }) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to delete settings.') } }
  const set = (key: keyof typeof values, value: string) => setValues(current => ({ ...current, [key]: key === 'currency' || key === 'company_logo_url' ? value : Number(value) || 0 }))
  return <><PageHeader eyebrow="Workspace / Settings" title="Settings" description="Configure workspace distribution and billing rules." /><div className="placeholder-grid"><div className="panel form-panel"><div className="form-section"><div className="section-title"><div><h2>Workspace settings</h2><span>{loaded ? 'Saved in Supabase' : 'Loading…'}</span></div></div><div className="field-grid"><label>Company %<input type="number" value={values.company_percent} onChange={e => set('company_percent', e.target.value)} /></label><label>Sales %<input type="number" value={values.sales_percent} onChange={e => set('sales_percent', e.target.value)} /></label><label>Technical %<input type="number" value={values.technical_percent} onChange={e => set('technical_percent', e.target.value)} /></label><label>Referral %<input type="number" value={values.referral_percent} onChange={e => set('referral_percent', e.target.value)} /></label><label>Currency<input value={values.currency} onChange={e => set('currency', e.target.value.toUpperCase())} /></label><label>Tax %<input type="number" value={values.tax_percent} onChange={e => set('tax_percent', e.target.value)} /></label><label className="wide">Company logo URL<input value={values.company_logo_url} onChange={e => set('company_logo_url', e.target.value)} /></label></div>{error && <div className="error-message">{error}</div>}<div style={{ display: 'flex', gap: 8, marginTop: 16 }}><button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save settings'}</button>{id && <button className="secondary-button" onClick={() => void reset()}>Delete settings</button>}</div></div></div><div className="panel insight-card"><Settings size={20} /><h3>Distribution rules</h3><b>{values.company_percent} · {values.sales_percent} · {values.technical_percent}</b><p>These rules are used by the calculator and project records. Changes apply to new calculations.</p></div></div></>
}

type ReportView = 'monthly' | 'quarterly' | 'yearly'
type ReportExportFormat = 'csv' | 'xlsx' | 'pdf'

interface ReportPeriodRow {
  label: string
  revenue: number
  projects: number
  paid: number
  pending: number
}

function reportDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function reportPeriodRows(data: ReportsData, view: ReportView, year: number): ReportPeriodRow[] {
  const labels = view === 'monthly'
    ? Array.from({ length: 12 }, (_, index) => new Date(year, index, 1).toLocaleString('en-US', { month: 'short' }))
    : view === 'quarterly' ? ['Q1', 'Q2', 'Q3', 'Q4'] : Array.from(new Set([year, ...data.projects.map(project => reportDate(project.project_date)?.getFullYear()).filter((value): value is number => Boolean(value))])).sort((a, b) => a - b).map(String)
  const matches = (value: string, date: Date | null) => {
    if (!date) return false
    if (view === 'monthly') return date.getFullYear() === year && date.getMonth() === labels.indexOf(value)
    if (view === 'quarterly') return date.getFullYear() === year && Math.floor(date.getMonth() / 3) === labels.indexOf(value)
    return date.getFullYear() === Number(value)
  }
  return labels.map(label => {
    const projects = data.projects.filter(project => matches(label, reportDate(project.project_date)))
    const payments = data.payments.filter(payment => matches(label, reportDate(payment.due_date)))
    return {
      label,
      revenue: projects.reduce((sum, project) => sum + Number(project.project_value || 0), 0),
      projects: projects.length,
      paid: payments.filter(payment => payment.paid_at).reduce((sum, payment) => sum + payment.amount, 0),
      pending: payments.filter(payment => !payment.paid_at).reduce((sum, payment) => sum + payment.amount, 0),
    }
  })
}

function reportCsvValue(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`
}

function escapeReportHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] || character))
}

function exportReportData(format: ReportExportFormat, title: string, sheets: Record<string, Record<string, unknown>[]>) {
  if (format === 'xlsx') {
    const workbook = XLSX.utils.book_new()
    Object.entries(sheets).forEach(([name, rows]) => {
      const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Message: 'No records for this report' }])
      XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31))
    })
    XLSX.writeFile(workbook, `advantrix-${title.toLowerCase().replace(/\s+/g, '-')}.xlsx`)
    return
  }
  if (format === 'csv') {
    const lines: string[] = []
    Object.entries(sheets).forEach(([name, rows]) => {
      lines.push(reportCsvValue(name))
      if (rows.length) {
        const headers = Object.keys(rows[0])
        lines.push(headers.map(reportCsvValue).join(','))
        rows.forEach(row => lines.push(headers.map(header => reportCsvValue(row[header])).join(',')))
      } else lines.push(reportCsvValue('No records for this report'))
      lines.push('')
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
    link.download = `advantrix-${title.toLowerCase().replace(/\s+/g, '-')}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 0)
    return
  }
  const tableMarkup = Object.entries(sheets).map(([name, rows]) => {
    const headers = rows.length ? Object.keys(rows[0]) : ['Message']
    const body = rows.length ? rows.map(row => `<tr>${headers.map(header => `<td>${escapeReportHtml(row[header])}</td>`).join('')}</tr>`).join('') : '<tr><td>No records for this report</td></tr>'
    return `<h2>${escapeReportHtml(name)}</h2><table><thead><tr>${headers.map(header => `<th>${escapeReportHtml(header)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`
  }).join('')
  const printWindow = window.open('', '_blank')
  if (printWindow) {
    printWindow.document.write(`<html><head><title>${escapeReportHtml(title)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#172033}h1{font-size:22px}h2{font-size:15px;margin:24px 0 8px}table{border-collapse:collapse;width:100%;margin-bottom:18px}th,td{border:1px solid #d9dee8;padding:7px;text-align:left;font-size:11px}th{background:#f1f5f9}</style></head><body><h1>${escapeReportHtml(title)}</h1>${tableMarkup}</body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }
}

function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null)
  const [view, setView] = useState<ReportView>('monthly')
  const [year, setYear] = useState(new Date().getFullYear())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const load = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true)
    setError('')
    try {
      const result = await getReportsData()
      setData(result)
      const years = result.projects.map(project => reportDate(project.project_date)?.getFullYear()).filter((value): value is number => Boolean(value))
      if (years.length && !years.includes(year)) setYear(Math.max(...years))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load reports.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => { void load() }, [])

  if (loading) return <><PageHeader eyebrow="Workspace / Reports" title="Reports" description="Live revenue and earnings reports from your workspace." /><div className="panel auth-loading" style={{ minHeight: 220 }}>Loading live report data…</div></>
  if (error || !data) return <><PageHeader eyebrow="Workspace / Reports" title="Reports" description="Live revenue and earnings reports from your workspace." /><div className="panel empty-state"><div className="empty-icon"><FileBarChart size={24} /></div><h2>Reports unavailable</h2><p>{error || 'No report data is available.'}</p><button className="primary-button" onClick={() => void load(true)}><RefreshCw size={15} /> Try again</button></div></>

  const rows = reportPeriodRows(data, view, year)
  const detailProjects = view === 'yearly' ? data.projects : data.projects.filter(project => reportDate(project.project_date)?.getFullYear() === year)
  const detailProjectIds = new Set(detailProjects.map(project => project.id))
  const distributions = data.distributions.filter(distribution => detailProjectIds.has(distribution.project_id))
  const employeeRows = data.employees.map(employee => ({
    Employee: employee.full_name,
    Department: data.departments.find(department => department.id === employee.department_id)?.name || 'Unassigned',
    Earnings: distributions.filter(distribution => distribution.employee_id === employee.id).reduce((sum, distribution) => sum + distribution.amount, 0),
    Status: employee.active ? 'Active' : 'Inactive',
  })).filter(row => row.Earnings > 0).sort((a, b) => b.Earnings - a.Earnings)
  const departmentRows = Array.from(distributions.reduce((groups, distribution) => {
    const employee = data.employees.find(item => item.id === distribution.employee_id)
    const name = data.departments.find(department => department.id === employee?.department_id)?.name || 'Unassigned'
    groups.set(name, (groups.get(name) || 0) + distribution.amount)
    return groups
  }, new Map<string, number>()).entries()).map(([Department, Revenue]) => ({ Department, Revenue })).sort((a, b) => b.Revenue - a.Revenue)
  const clientRows = Array.from(detailProjects.reduce((groups, project) => {
    const current = groups.get(project.client_name) || { Client: project.client_name, Projects: 0, Revenue: 0 }
    current.Projects += 1
    current.Revenue += Number(project.project_value || 0)
    groups.set(project.client_name, current)
    return groups
  }, new Map<string, { Client: string; Projects: number; Revenue: number }>()).values()).sort((a, b) => b.Revenue - a.Revenue)
  const projectNames = new Map(data.projects.map(project => [project.id, project.project_name]))
  const pendingRows = data.payments.filter(payment => !payment.paid_at).map(payment => ({
    Payment: payment.description,
    Project: projectNames.get(payment.project_id) || 'Unknown project',
    Due: payment.due_date,
    Amount: payment.amount,
    Type: payment.payment_type,
  })).sort((a, b) => a.Due.localeCompare(b.Due))
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0)
  const paidRevenue = rows.reduce((sum, row) => sum + row.paid, 0)
  const pendingRevenue = pendingRows.reduce((sum, row) => sum + row.Amount, 0)
  const moneyFor = (value: number) => {
    try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: data.currency, maximumFractionDigits: 0 }).format(value) } catch { return money(value) }
  }
  const formatRows = (items: Record<string, unknown>[]) => items.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'number' && ['Revenue', 'Earnings', 'Amount', 'Paid', 'Pending'].includes(key) ? moneyFor(value) : value])))
  const sheets = {
    Summary: formatRows(rows.map(row => ({ Period: row.label, Revenue: row.revenue, Projects: row.projects, Paid: row.paid, Pending: row.pending }))),
    Employees: formatRows(employeeRows),
    Departments: formatRows(departmentRows),
    Clients: formatRows(clientRows),
    'Pending Payments': formatRows(pendingRows),
  }
  const reportTitle = `${view[0].toUpperCase()}${view.slice(1)} report${view === 'yearly' ? '' : ` - ${year}`}`
  return <><PageHeader eyebrow="Workspace / Reports" title="Reports" description="Live revenue, earnings, clients, and payment performance from Supabase." action={<div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}><button className="secondary-button" onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={15} />{refreshing ? 'Refreshing…' : 'Refresh'}</button><button className="filter-button" onClick={() => exportReportData('csv', reportTitle, sheets)}><Download size={15} /> CSV</button><button className="filter-button" onClick={() => exportReportData('xlsx', reportTitle, sheets)}><FileSpreadsheet size={15} /> Excel</button><button className="primary-button" onClick={() => exportReportData('pdf', reportTitle, sheets)}><FileText size={15} /> PDF</button></div>} />
    <div className="toolbar"><div style={{ display: 'flex', gap: 6 }}><button className={view === 'monthly' ? 'primary-button' : 'filter-button'} onClick={() => setView('monthly')}>Monthly</button><button className={view === 'quarterly' ? 'primary-button' : 'filter-button'} onClick={() => setView('quarterly')}>Quarterly</button><button className={view === 'yearly' ? 'primary-button' : 'filter-button'} onClick={() => setView('yearly')}>Yearly</button></div>{view !== 'yearly' && <select className="filter-button" value={year} onChange={event => setYear(Number(event.target.value))}>{Array.from(new Set([new Date().getFullYear(), ...data.projects.map(project => reportDate(project.project_date)?.getFullYear()).filter((value): value is number => Boolean(value))])).sort((a, b) => b - a).map(option => <option key={option} value={option}>{option}</option>)}</select>}</div>
    <section className="kpi-grid"><div className="kpi-card"><div className="kpi-icon blue"><CircleDollarSign size={18} /></div><div className="kpi-label">Reported revenue</div><div className="kpi-value">{moneyFor(totalRevenue)}</div><div className="kpi-foot"><span>{detailProjects.length} projects</span></div></div><div className="kpi-card"><div className="kpi-icon teal"><WalletCards size={18} /></div><div className="kpi-label">Paid payments</div><div className="kpi-value">{moneyFor(paidRevenue)}</div><div className="kpi-foot"><span>based on due period</span></div></div><div className="kpi-card"><div className="kpi-icon orange"><WalletCards size={18} /></div><div className="kpi-label">Pending payments</div><div className="kpi-value">{moneyFor(pendingRevenue)}</div><div className="kpi-foot"><span>{pendingRows.length} unpaid records</span></div></div><div className="kpi-card"><div className="kpi-icon violet"><UsersRound size={18} /></div><div className="kpi-label">Employee earnings</div><div className="kpi-value">{moneyFor(employeeRows.reduce((sum, row) => sum + row.Earnings, 0))}</div><div className="kpi-foot"><span>{employeeRows.length} earners</span></div></div></section>
    <div className="panel" style={{ marginBottom: 18 }}><div className="panel-heading"><div><h2>{reportTitle}</h2><span>Revenue by reporting period</span></div><span className="soft-badge">Live Supabase data</span></div><div className="table-scroll"><table><thead><tr><th>Period</th><th>Revenue</th><th>Projects</th><th>Paid</th><th>Pending</th></tr></thead><tbody>{rows.map(row => <tr key={row.label}><td style={{ color: 'var(--text)', fontWeight: 600 }}>{row.label}</td><td>{moneyFor(row.revenue)}</td><td>{row.projects}</td><td>{moneyFor(row.paid)}</td><td>{moneyFor(row.pending)}</td></tr>)}</tbody></table></div></div>
    <div className="dashboard-grid"><ReportTable title="Employee earnings" subtitle="Distribution earnings by employee" headers={['Employee', 'Department', 'Earnings', 'Status']} rows={employeeRows.map(row => ({ ...row, Earnings: moneyFor(row.Earnings) }))} /><ReportTable title="Department revenue" subtitle="Earnings grouped by department" headers={['Department', 'Revenue']} rows={departmentRows.map(row => ({ ...row, Revenue: moneyFor(row.Revenue) }))} /></div>
    <div className="dashboard-grid"><ReportTable title="Client revenue" subtitle="Project revenue by client" headers={['Client', 'Projects', 'Revenue']} rows={clientRows.map(row => ({ ...row, Revenue: moneyFor(row.Revenue) }))} /><ReportTable title="Pending payments" subtitle="All unpaid payment records" headers={['Payment', 'Project', 'Due', 'Amount', 'Type']} rows={pendingRows.map(row => ({ ...row, Amount: moneyFor(row.Amount) }))} /></div>
  </>
}

function ReportTable({ title, subtitle, headers, rows }: { title: string; subtitle: string; headers: string[]; rows: Record<string, unknown>[] }) {
  return <div className="panel"><div className="panel-heading"><div><h2>{title}</h2><span>{subtitle}</span></div></div><div className="table-scroll"><table><thead><tr>{headers.map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={`${title}-${index}`}>{headers.map(header => <td key={header} style={header === headers[0] ? { color: 'var(--text)', fontWeight: 600 } : undefined}>{String(row[header] ?? '—')}</td>)}</tr>) : <tr><td colSpan={headers.length} style={{ textAlign: 'center' }}>No records for this period.</td></tr>}</tbody></table></div></div>
}

const analyticsColors = ['#2563eb', '#8b5cf6', '#14b8a6', '#f59e0b', '#ec4899', '#06b6d4', '#f97316']

function AnalyticsChart({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <div className="panel"><div className="panel-heading"><div><h2>{title}</h2><span>{subtitle}</span></div><span className="soft-badge">Live</span></div><div style={{ height: 245, marginTop: 18 }}>{children}</div></div>
}

function AnalyticsPage() {
  const [data, setData] = useState<ReportsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = async () => {
    setError('')
    try { setData(await getReportsData()) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load analytics.') } finally { setLoading(false) }
  }
  useEffect(() => {
    void load()
    if (!supabase) return
    const realtimeClient = supabase
    const channel = realtimeClient.channel('analytics-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_distributions' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_members' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'departments' }, () => void load())
      .subscribe()
    return () => { void realtimeClient.removeChannel(channel) }
  }, [])

  const charts = useMemo(() => {
    if (!data) return null
    const monthly = Array.from({ length: 12 }, (_, month) => {
      const projects = data.projects.filter(project => new Date(project.project_date).getMonth() === month)
      return { name: new Date(2026, month, 1).toLocaleString('en-US', { month: 'short' }), revenue: projects.reduce((sum, project) => sum + project.project_value, 0), company: projects.reduce((sum, project) => sum + project.company_share, 0) }
    })
    const byDepartment = new Map<string, number>()
    const byEmployee = new Map<string, number>()
    data.distributions.forEach(item => {
      const employee = data.employees.find(person => person.id === item.employee_id)
      const department = data.departments.find(value => value.id === employee?.department_id)?.name || 'Unassigned'
      byDepartment.set(department, (byDepartment.get(department) || 0) + item.amount)
      if (employee) byEmployee.set(employee.full_name, (byEmployee.get(employee.full_name) || 0) + item.amount)
    })
    const byClient = new Map<string, number>()
    const byType = new Map<string, number>()
    data.projects.forEach(project => {
      byClient.set(project.client_name, (byClient.get(project.client_name) || 0) + project.project_value)
      project.project_types.forEach(type => byType.set(type, (byType.get(type) || 0) + project.project_value))
    })
    const paymentData = [{ name: 'Collected', value: data.payments.filter(payment => payment.paid_at).reduce((sum, payment) => sum + payment.amount, 0) }, { name: 'Outstanding', value: data.payments.filter(payment => !payment.paid_at).reduce((sum, payment) => sum + payment.amount, 0) }]
    const ranking = (values: Map<string, number>) => Array.from(values, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8)
    return { monthly, departments: ranking(byDepartment), employees: ranking(byEmployee), clients: ranking(byClient), types: ranking(byType), paymentData, outstanding: data.payments.filter(payment => !payment.paid_at).map(payment => ({ name: payment.description || 'Payment', value: payment.amount })).sort((a, b) => b.value - a.value).slice(0, 8) }
  }, [data])

  if (loading) return <><PageHeader eyebrow="Workspace / Analytics" title="Analytics" description="Live performance intelligence from your workspace." /><div className="panel auth-loading" style={{ minHeight: 300 }}>Loading live analytics…</div></>
  if (error || !data || !charts) return <><PageHeader eyebrow="Workspace / Analytics" title="Analytics" description="Live performance intelligence from your workspace." /><div className="panel empty-state"><h2>Analytics unavailable</h2><p>{error || 'No analytics data is available.'}</p><button className="primary-button" onClick={() => { setLoading(true); void load() }}>Try again</button></div></>
  const currency = (value: number) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: data.currency, maximumFractionDigits: 0 }).format(value) } catch { return money(value) } }
  const axis = { tick: { fill: 'var(--muted)', fontSize: 10 }, axisLine: false, tickLine: false }
  const bars = (items: { name: string; value: number }[], color = '#2563eb') => <ResponsiveContainer width="100%" height="100%"><BarChart data={items} layout="vertical" margin={{ left: 20, right: 18 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" /><XAxis type="number" tickFormatter={value => currency(value)} {...axis} /><YAxis type="category" dataKey="name" width={95} {...axis} /><Tooltip formatter={(value: number) => currency(value)} /><Bar dataKey="value" fill={color} radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer>
  return <><PageHeader eyebrow="Workspace / Analytics" title="Analytics" description="Live revenue, collections, profitability, and team performance." action={<button className="secondary-button" onClick={() => { setLoading(true); void load() }}><RefreshCw size={15} /> Refresh</button>} /><div className="dashboard-grid"><AnalyticsChart title="Monthly revenue" subtitle="Project value by month"><ResponsiveContainer width="100%" height="100%"><LineChart data={charts.monthly}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" {...axis} /><YAxis tickFormatter={value => currency(value)} {...axis} /><Tooltip formatter={(value: number) => currency(value)} /><Line type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={3} dot={false} /></LineChart></ResponsiveContainer></AnalyticsChart><AnalyticsChart title="Company profit" subtitle="Company share by month"><ResponsiveContainer width="100%" height="100%"><AreaChart data={charts.monthly}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" {...axis} /><YAxis tickFormatter={value => currency(value)} {...axis} /><Tooltip formatter={(value: number) => currency(value)} /><Area type="monotone" dataKey="company" stroke="#8b5cf6" fill="#8b5cf633" /></AreaChart></ResponsiveContainer></AnalyticsChart></div><div className="dashboard-grid"><AnalyticsChart title="Revenue by department" subtitle="Employee distributions">{bars(charts.departments, '#14b8a6')}</AnalyticsChart><AnalyticsChart title="Revenue by employee" subtitle="Individual earnings">{bars(charts.employees, '#8b5cf6')}</AnalyticsChart></div><div className="dashboard-grid"><AnalyticsChart title="Revenue by client" subtitle="Highest-value clients">{bars(charts.clients)}</AnalyticsChart><AnalyticsChart title="Revenue by project type" subtitle="Project type contribution">{bars(charts.types, '#f59e0b')}</AnalyticsChart></div><div className="dashboard-grid"><AnalyticsChart title="Payment collection" subtitle="Collected versus outstanding"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={charts.paymentData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={4}>{charts.paymentData.map((item, index) => <Cell key={item.name} fill={analyticsColors[index]} />)}</Pie><Tooltip formatter={(value: number) => currency(value)} /></PieChart></ResponsiveContainer></AnalyticsChart><AnalyticsChart title="Outstanding payments" subtitle="Unpaid payment records">{bars(charts.outstanding, '#f97316')}</AnalyticsChart></div><div className="dashboard-grid"><AnalyticsChart title="Top clients" subtitle="Top eight by revenue">{bars(charts.clients.slice(0, 5), '#2563eb')}</AnalyticsChart><AnalyticsChart title="Top employees" subtitle="Top eight by earnings">{bars(charts.employees.slice(0, 5), '#8b5cf6')}</AnalyticsChart></div><AnalyticsChart title="Top project types" subtitle="Top eight by revenue">{bars(charts.types.slice(0, 8), '#f59e0b')}</AnalyticsChart></>
}

function PlaceholderPage({ page, onNew }: { page: Page; onNew: () => void }) { const titles: Record<string, string> = { 'Team Management': 'Team management', Payments: 'Payments', Reports: 'Reports', Analytics: 'Analytics', Settings: 'Settings' }; return <><PageHeader eyebrow={`Workspace / ${page}`} title={titles[page]} description="A clear view of your business performance, ready when you need it." action={page === 'Reports' ? <button className="primary-button"><Download size={17} /> Export report</button> : undefined} /><div className="placeholder-grid"><div className="panel empty-state"><div className="empty-icon"><FileText size={24} /></div><h2>{page === 'Analytics' ? 'Your analytics are coming together' : `${titles[page]} is ready to configure`}</h2><p>Connect your workspace data to unlock detailed insights and streamlined controls.</p>{page === 'Team Management' && <button className="primary-button" onClick={onNew}><Plus size={17} /> Add team member</button>}</div><div className="panel insight-card"><TrendingUp size={20} /><h3>Workspace health</h3><b>Excellent</b><p>Your revenue distribution is on track this month.</p></div></div></> }

export default App
