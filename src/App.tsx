import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import {
  ArrowUpRight, BarChart3, Bell, BriefcaseBusiness, Calculator, CalendarDays,
  ChevronDown, CircleDollarSign, Download, FileBarChart, FileText,
  LayoutDashboard, Menu, Moon, MoreHorizontal, PackagePlus,
  FileSpreadsheet, Plus, Search, Settings, ShieldCheck, Sun, TrendingUp,
  UsersRound, WalletCards, X, Zap,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import * as XLSX from 'xlsx'
import { useAuth } from './lib/auth'
import { createProject, createProjects, deleteProject, listProjects } from './lib/projects'
import { calculateDistribution } from './lib/distribution'
import type { Project, ProjectInput } from './lib/types'

type Page = 'Dashboard' | 'New Project' | 'Projects' | 'Calculator' | 'Import Data' | 'Team Management' | 'Reports' | 'Analytics' | 'Settings'

const navGroups = [
  { label: 'Workspace', items: [['Dashboard', LayoutDashboard], ['New Project', PackagePlus], ['Projects', BriefcaseBusiness], ['Calculator', Calculator], ['Import Data', FileSpreadsheet]] },
  { label: 'Manage', items: [['Team Management', UsersRound], ['Reports', FileBarChart], ['Analytics', BarChart3]] },
  { label: 'System', items: [['Settings', Settings]] },
] as const

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`
function toProjectRow(project: Project) {
  const initials = project.client_name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
  return { id: project.project_code, client: project.client_name, project: project.project_name, type: project.project_types[0] || 'General', amount: project.project_value, date: project.project_date, status: project.status === 'in_progress' ? 'In progress' : project.status[0].toUpperCase() + project.status.slice(1), initials, tone: 'blue', company: project.company_share, sales: project.sales_share, technical: project.technical_share, video: project.video_share, referral: project.referral_share }
}

function LoginScreen({ onSignIn }: { onSignIn: (email: string, password: string) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email || !password) { setError('Email and password are required.'); return }
    setSubmitting(true); setError('')
    try { await onSignIn(email, password) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to sign in.') } finally { setSubmitting(false) }
  }
  return <div className="auth-screen"><form className="panel auth-card" onSubmit={submit}><div className="brand auth-brand"><div className="brand-mark"><Zap size={16} fill="currentColor" /></div><div><strong>THE ADVANTRIX</strong><span>Work Share</span></div></div><div className="eyebrow">Secure workspace</div><h1>Sign in to Advantrix</h1><p>Use your workspace credentials to continue.</p><label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@company.com" /></label><label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="••••••••" /></label>{error && <div className="error-message">{error}</div>}<button className="primary-button wide-button" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button></form></div>
}

function App() {
  const auth = useAuth()
  const [page, setPage] = useState<Page>('Dashboard')
  const [dark, setDark] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [remoteProjects, setRemoteProjects] = useState<Project[]>([])
  const [dataError, setDataError] = useState('')

  useEffect(() => {
    if (!auth.session) return
    void listProjects().then(setRemoteProjects).catch(error => setDataError(error instanceof Error ? error.message : 'Unable to load projects.'))
  }, [auth.session])

  if (auth.loading) return <div className="auth-loading">Loading your workspace…</div>
  if (auth.configured && !auth.session) return <LoginScreen onSignIn={auth.signIn} />
  const displayedProjects = remoteProjects.map(toProjectRow)

  return (
    <div className={`app-shell ${dark ? 'dark' : ''}`}>
      <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Zap size={16} fill="currentColor" /></div>
          <div><strong>THE ADVANTRIX</strong><span>Work Share</span></div>
          <button className="icon-button mobile-close" onClick={() => setMobileNav(false)}><X size={18} /></button>
        </div>
        <div className="workspace-switcher"><div className="workspace-avatar">A</div><div><b>Advantrix HQ</b><span>Admin workspace</span></div><ChevronDown size={15} /></div>
        <nav>
          {navGroups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(([label, Icon]) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label); setMobileNav(false) }}><Icon size={17} /><span>{label}</span>{label === 'Projects' && <em>{remoteProjects.length || 0}</em>}</button>)}</div>)}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><ShieldCheck size={17} /><div><b>All systems operational</b><span>Data synced just now</span></div></div><div className="profile"><div className="profile-avatar">{(auth.profile?.full_name || 'A').slice(0, 2).toUpperCase()}</div><div><b>{auth.profile?.full_name || 'Administrator'}</b><span>{auth.profile?.role || 'Administrator'}</span></div><MoreHorizontal size={18} /></div></div>
      </aside>
      <main className="main">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>{page}</b></div><div className="top-actions"><div className="search"><Search size={16} /><input placeholder="Search anything..." /><kbd>⌘ K</kbd></div><button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={18} /> : <Moon size={18} />}</button><div className="notification-wrap"><button className="icon-button" onClick={() => setShowNotifications(!showNotifications)}><Bell size={18} /></button>{showNotifications && <div className="notification-popover"><b>Notifications</b><p>No new notifications</p></div>}</div><div className="top-avatar">{(auth.profile?.full_name || 'A').slice(0, 2).toUpperCase()}</div></div></header>
        <div className="content">{dataError && <div className="error-message global-error">{dataError}</div>}{page === 'Dashboard' ? <Dashboard onNew={() => setPage('New Project')} rows={displayedProjects} userName={auth.profile?.full_name || 'Administrator'} /> : page === 'New Project' || page === 'Calculator' ? <CalculatorPage mode={page} onBack={() => setPage('Dashboard')} onCreated={project => { setRemoteProjects(current => [project, ...current]); setPage('Projects') }} /> : page === 'Projects' ? <ProjectsPage onNew={() => setPage('New Project')} rows={displayedProjects} onDelete={async id => { await deleteProject(id); setRemoteProjects(current => current.filter(project => project.id !== id)) }} /> : page === 'Import Data' ? <ImportDataPage onImported={imported => { setRemoteProjects(current => [...imported, ...current]); setPage('Projects') }} /> : <PlaceholderPage page={page} onNew={() => setPage('New Project')} />}</div>
      </main>
    </div>
  )
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ onNew, rows, userName }: { onNew: () => void; rows: ReturnType<typeof toProjectRow>[]; userName: string }) {
  const totalRevenue = rows.reduce((total, project) => total + project.amount, 0)
  const companyEarnings = rows.reduce((total, project) => total + project.company, 0)
  const salesEarnings = rows.reduce((total, project) => total + project.sales, 0)
  const technicalEarnings = rows.reduce((total, project) => total + project.technical, 0)
  const videoEarnings = rows.reduce((total, project) => total + project.video, 0)
  const referralEarnings = rows.reduce((total, project) => total + project.referral, 0)
  const monthlyRevenue = Array.from({ length: 12 }, (_, index) => ({ month: new Date(2024, index, 1).toLocaleString('en-US', { month: 'short' }), revenue: rows.filter(project => new Date(project.date).getMonth() === index).reduce((total, project) => total + project.amount, 0) }))
  const departmentData = [
    { name: 'Company', value: totalRevenue ? companyEarnings / totalRevenue * 100 : 0, amount: money(companyEarnings), color: '#2563eb' },
    { name: 'Sales', value: totalRevenue ? salesEarnings / totalRevenue * 100 : 0, amount: money(salesEarnings), color: '#8b5cf6' },
    { name: 'Technical', value: totalRevenue ? technicalEarnings / totalRevenue * 100 : 0, amount: money(technicalEarnings), color: '#14b8a6' },
    { name: 'Video', value: totalRevenue ? videoEarnings / totalRevenue * 100 : 0, amount: money(videoEarnings), color: '#f59e0b' },
  ]
  const kpis = [
    ['Total revenue', money(totalRevenue), 'Live', CircleDollarSign, 'blue', 'from projects'],
    ['Active projects', String(rows.filter(project => project.status === 'In progress' || project.status === 'Pending').length), 'Live', BriefcaseBusiness, 'violet', 'current pipeline'],
    ['Company earnings', money(companyEarnings), '10%', WalletCards, 'indigo', 'workspace rule'],
    ['Sales earnings', money(salesEarnings), '30%', TrendingUp, 'purple', 'workspace rule'],
    ['Technical earnings', money(technicalEarnings), '60%', Zap, 'teal', 'before video'],
    ['Video team earnings', money(videoEarnings), 'Live', Zap, 'orange', 'from projects'],
    ['Referral commission', money(referralEarnings), 'Live', UsersRound, 'orange', 'from projects'],
    ['Monthly revenue', money(totalRevenue), 'Live', CalendarDays, 'current total'],
  ] as const
  return <><PageHeader eyebrow={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} title={`Good morning, ${userName}`} description="Here's what's happening with your work share today." action={<button className="primary-button" onClick={onNew}><Plus size={17} /> New project</button>} />
    <section className="kpi-grid">{kpis.map(([label, value, growth, Icon, color, note]) => <div className="kpi-card" key={label}><div className={`kpi-icon ${color}`}><Icon size={18} /></div><div className="kpi-label">{label}<span className="kpi-more">•••</span></div><div className="kpi-value">{value}</div><div className="kpi-foot"><span className="positive"><ArrowUpRight size={14} />{growth}</span><span>{note}</span></div></div>)}</section>
    <section className="dashboard-grid"><div className="panel revenue-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><span>Monthly revenue performance</span></div><button className="select-button">This year <ChevronDown size={14} /></button></div><div className="chart-legend"><span><i className="legend-dot blue-dot" />Revenue</span><b>{money(totalRevenue)} <small>Live</small></b></div><div className="area-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthlyRevenue} margin={{ top: 12, right: 4, left: -20, bottom: 0 }}><defs><linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.2} /><stop offset="100%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={v => `₹${v / 1000}k`} /><Tooltip formatter={(value) => [money(Number(value)), 'Revenue']} contentStyle={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--panel)', color: 'var(--text)' }} /><Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2.5} fill="url(#revenueGradient)" /></AreaChart></ResponsiveContainer></div></div>
      <div className="panel department-panel"><div className="panel-heading"><div><h2>Department earnings</h2><span>Distribution across teams</span></div><button className="more-button"><MoreHorizontal size={18} /></button></div><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={departmentData} innerRadius={63} outerRadius={88} paddingAngle={3} dataKey="value" stroke="none">{departmentData.map(d => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip formatter={(value) => [`${value}%`, 'Share']} /></PieChart></ResponsiveContainer><div className="donut-center"><b>{money(totalRevenue)}</b><span>Total pool</span></div></div><div className="department-list">{departmentData.map(d => <div key={d.name}><span><i style={{ background: d.color }} />{d.name}</span><b>{d.amount} <small>{d.value.toFixed(1)}%</small></b></div>)}</div></div></section>
    <section className="bottom-grid"><div className="panel projects-panel"><div className="panel-heading"><div><h2>Recent projects</h2><span>Latest work share activity</span></div><button className="text-button">View all <ArrowUpRight size={15} /></button></div><ProjectTable compact rows={rows} /></div><div className="panel payments-panel"><div className="panel-heading"><div><h2>Upcoming payments</h2><span>Next 30 days</span></div><CalendarDays size={18} className="muted-icon" /></div><div className="payment-list"><span className="section-title">No upcoming payments</span></div><button className="full-button">View payment schedule <ArrowUpRight size={15} /></button></div></section>
  </>
}

function ProjectTable({ compact = false, rows, onDelete }: { compact?: boolean; rows: ReturnType<typeof toProjectRow>[]; onDelete?: (id: string) => Promise<void> }) {
  return <div className="table-scroll"><table><thead><tr><th>Project</th><th>Client</th><th>Amount</th><th>Distribution</th><th>Status</th>{!compact && <th>Actions</th>}</tr></thead><tbody>{rows.map(p => <tr key={p.id}><td><div className="project-cell"><div className={`company-avatar ${p.tone}`}>{p.initials}</div><div><b>{p.project}</b><span>{p.id} · {p.type}</span></div></div></td><td>{p.client}</td><td><b>{money(p.amount)}</b></td><td><div className="mini-distribution"><i style={{ width: '10%' }} /><i style={{ width: '30%' }} /><i style={{ width: '60%' }} /></div><span>10 · 30 · 60</span></td><td><span className={`status ${p.status.toLowerCase().replace(' ', '-')}`}><i />{p.status}</span></td>{!compact && <td><button className="row-action" onClick={() => { if (onDelete && window.confirm(`Delete ${p.project}?`)) void onDelete(p.id) }} aria-label={`Delete ${p.project}`}><X size={15} /></button></td>}</tr>)}</tbody></table></div>
}

function ProjectsPage({ onNew, rows, onDelete }: { onNew: () => void; rows: ReturnType<typeof toProjectRow>[]; onDelete: (id: string) => Promise<void> }) { return <><PageHeader eyebrow="Workspace / Projects" title="Projects" description="Track every project, payout, and revenue distribution." action={<button className="primary-button" onClick={onNew}><Plus size={17} /> New project</button>} /><div className="toolbar"><div className="search table-search"><Search size={16} /><input placeholder="Search projects..." /></div><button className="filter-button">All statuses <ChevronDown size={14} /></button><button className="filter-button"><Download size={15} /> Export</button></div><div className="panel all-projects-panel"><ProjectTable rows={rows} onDelete={onDelete} /></div></> }

function CalculatorPage({ mode, onBack, onCreated }: { mode: Page; onBack: () => void; onCreated: (project: Project) => void }) {
  const formRef = useRef<HTMLDivElement>(null)
  const [amount, setAmount] = useState(30000); const [referral, setReferral] = useState(true); const [videoEnabled, setVideoEnabled] = useState(false); const [videoCost, setVideoCost] = useState(10000)
  const [saving, setSaving] = useState(false); const [formError, setFormError] = useState('')
  const allocations = useMemo(() => calculateDistribution({ projectValue: amount, referralEnabled: referral, referralPercent: 10, videoEnabled, videoCost }), [amount, referral, videoEnabled, videoCost])
  const saveProject = async () => {
    setFormError('')
    if (amount <= 0) { setFormError('Project value must be greater than zero.'); return }
    if (allocations.error) { setFormError(allocations.error); return }
    setSaving(true)
    try {
      const value = (name: string) => formRef.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value.trim() || ''
      const selectedTypes = Array.from(formRef.current?.querySelectorAll<HTMLButtonElement>('.type-chip.selected') || []).map(button => button.textContent?.replace('✓', '').trim() || '').filter(Boolean)
      const project = await createProject({ clientName: value('clientName'), companyName: value('companyName'), contactNumber: value('contactNumber'), email: value('email'), projectName: value('projectName'), projectValue: amount, projectDate: value('projectDate') || new Date().toISOString().slice(0, 10), projectTypes: selectedTypes, referralEnabled: referral, referralPersonName: value('referralPersonName'), referralType: value('referralType') as 'internal' | 'external', referralPercent: 10, videoEnabled, videoCost })
      onCreated(project)
    } catch (error) { setFormError(error instanceof Error ? error.message : 'Unable to create project.') } finally { setSaving(false) }
  }
  return <><PageHeader eyebrow={mode === 'New Project' ? 'Workspace / New project' : 'Workspace / Calculator'} title={mode === 'New Project' ? 'Create a new project' : 'Live calculator'} description={mode === 'New Project' ? 'Set up a project and preview the revenue split before saving.' : 'Model project distributions instantly with the rules that power Advantrix.'} action={mode === 'New Project' ? <button className="secondary-button" onClick={onBack}>Save as draft</button> : undefined} /><div className="calculator-layout"><div className="panel form-panel" ref={formRef}><div className="form-section"><div className="section-title"><div><h2>Project details</h2><span>Core information about this engagement</span></div><span className="step">01</span></div><div className="field-grid"><label>Client name<input name="clientName" placeholder="e.g. Northstar Labs" /></label><label>Company name<input name="companyName" placeholder="e.g. Northstar Labs Pvt. Ltd." /></label><label>Contact number<input name="contactNumber" placeholder="+91 98765 43210" /></label><label>Email address<input name="email" placeholder="hello@company.com" type="email" /></label><label className="wide">Project name<input name="projectName" placeholder="e.g. E-commerce platform redesign" /></label><label>Project value (₹)<div className="money-input"><span>₹</span><input value={amount} onChange={e => setAmount(Number(e.target.value) || 0)} /></div></label><label>Project date<input name="projectDate" type="date" defaultValue="2024-07-30" /></label></div></div><div className="form-section"><div className="section-title"><div><h2>Project type</h2><span>Select all services included in this project</span></div></div><div className="type-chips">{['Website Development', 'Web Application', 'Mobile App', 'Branding', 'UI/UX', 'SEO', 'Digital Marketing', 'Video Production'].map((type, i) => { const selected = i < 2 || (type === 'Video Production' && videoEnabled); return <button className={`type-chip ${selected ? 'selected' : ''}`} key={type} onClick={() => type === 'Video Production' && setVideoEnabled(!videoEnabled)}><span>{selected ? '✓' : '+'}</span>{type}</button> })}</div></div><div className="form-section"><div className="section-title"><div><h2>Referral project?</h2><span>Split commission equally from sales and technical</span></div><button className={`toggle ${referral ? 'on' : ''}`} onClick={() => setReferral(!referral)}><i /></button></div>{referral && <div className="referral-fields">  <label>Referral person name<input name="referralPersonName" placeholder="e.g. Priya Mehta" /></label><label>Referral type<select name="referralType" defaultValue="External"><option>External</option><option>Internal</option></select></label><label>Commission<input value="10%" readOnly /></label></div>}</div><div className="form-section"><div className="section-title"><div><h2>Video production</h2><span>Deduct production costs from technical allocation</span></div><span className="soft-badge">Optional</span></div><div className="video-row"><label>Video production cost (₹)<div className="money-input"><span>₹</span><input value={videoCost} onChange={e => setVideoCost(Number(e.target.value) || 0)} /></div></label><div className="video-hint"><Zap size={16} /><span>{videoEnabled ? <>Video Production is selected above<br /><b>Max available: {money(allocations.technicalAllocation)}</b></> : <>Select Video Production to apply this cost<br /><b>Max available: {money(allocations.technicalAllocation)}</b></>}</span></div></div>{formError && <div className="error-message">{formError}</div>}</div></div><div className="panel preview-panel"><div className="preview-head"><div><div className="eyebrow">Live preview</div><h2>Revenue distribution</h2></div><span className="live-dot"><i />Live</span></div><div className="preview-total"><span>Invoice total</span><b>{money(amount)}</b></div><div className="allocation-list"><Allocation name="Company" amount={allocations.company} percent={10} color="blue" /><Allocation name="Sales team" amount={allocations.sales} percent={referral ? 25 : 30} color="violet" /><Allocation name="Technical team" amount={allocations.technical} percent={referral ? 55 : 60} color="teal" /><Allocation name="Video team" amount={allocations.video} percent={amount ? Math.round(allocations.video / amount * 100) : 0} color="orange" /><Allocation name="Referral partner" amount={allocations.referral} percent={referral ? 10 : 0} color="pink" /></div><div className="total-check"><span><ShieldCheck size={15} />Total distribution</span><b>{money(allocations.total)}</b></div><button className="primary-button wide-button" onClick={() => void saveProject()} disabled={saving}><PackagePlus size={17} />{saving ? 'Saving…' : 'Create project'}</button><p className="preview-note">Shares are calculated using your workspace rules.<br />You can edit these in Settings.</p></div></div></>
}

function Allocation({ name, amount, percent, color }: { name: string; amount: number; percent: number; color: string }) { return <div className="allocation"><div className="allocation-top"><span><i className={`allocation-dot ${color}`} />{name}</span><b>{money(amount)}</b></div><div className="progress-track"><div className={`progress-fill ${color}`} style={{ width: `${percent}%` }} /></div><small>{percent}% share</small></div> }

function ImportDataPage({ onImported }: { onImported: (projects: Project[]) => void }) {
  const [rows, setRows] = useState<ProjectInput[]>([])
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [duplicates, setDuplicates] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const requiredColumns = ['clientName', 'projectName', 'projectValue', 'projectDate']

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
    setFileName(file.name); setRows([]); setDuplicates([]); setError('')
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
    if (!rows.length || duplicates.length) return
    setSaving(true); setError('')
    try { onImported(await createProjects(rows)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to import records.') } finally { setSaving(false) }
  }

  return <><PageHeader eyebrow="Workspace / Import data" title="Import data" description="Upload real project data when your workspace is ready." /><div className="placeholder-grid"><div className="panel form-panel"><div className="form-section"><div className="section-title"><div><h2>Upload CSV or XLSX</h2><span>Required columns: clientName, projectName, projectValue, projectDate</span></div><span className="soft-badge">Preview first</span></div><label className="file-drop"><FileSpreadsheet size={22} /><span>{fileName || 'Choose a CSV or XLSX file'}</span><small>Nothing is imported until you confirm.</small><input type="file" accept=".csv,.xlsx,.xls" onChange={event => void handleFile(event)} /></label>{error && <div className="error-message">{error}</div>}{duplicates.length > 0 && <div className="error-message">Duplicate records found: {duplicates.join(', ')}. Resolve duplicates before importing.</div>}</div>{rows.length > 0 && <div className="form-section"><div className="section-title"><div><h2>Import preview</h2><span>{rows.length} valid record{rows.length === 1 ? '' : 's'} ready for review</span></div><button className="primary-button" disabled={saving || duplicates.length > 0} onClick={() => void importRows()}>{saving ? 'Importing…' : 'Confirm import'}</button></div><div className="table-scroll"><table><thead><tr><th>Client</th><th>Project</th><th>Value</th><th>Date</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.clientName}-${row.projectName}-${index}`}><td>{row.clientName}</td><td>{row.projectName}</td><td>{money(row.projectValue)}</td><td>{row.projectDate}</td></tr>)}</tbody></table></div></div>}</div><div className="panel insight-card"><FileSpreadsheet size={20} /><h3>Safe import workflow</h3><b>{rows.length ? `${rows.length} records ready` : 'No file selected'}</b><p>Records are validated in the browser, duplicate rows are blocked, and imports are written to Supabase only after confirmation.</p></div></div></>
}

function PlaceholderPage({ page, onNew }: { page: Page; onNew: () => void }) { const titles: Record<string, string> = { 'Team Management': 'Team management', Reports: 'Reports', Analytics: 'Analytics', Settings: 'Settings' }; return <><PageHeader eyebrow={`Workspace / ${page}`} title={titles[page]} description="A clear view of your business performance, ready when you need it." action={page === 'Reports' ? <button className="primary-button"><Download size={17} /> Export report</button> : undefined} /><div className="placeholder-grid"><div className="panel empty-state"><div className="empty-icon"><FileText size={24} /></div><h2>{page === 'Analytics' ? 'Your analytics are coming together' : `${titles[page]} is ready to configure`}</h2><p>Connect your workspace data to unlock detailed insights and streamlined controls.</p>{page === 'Team Management' && <button className="primary-button" onClick={onNew}><Plus size={17} /> Add team member</button>}</div><div className="panel insight-card"><TrendingUp size={20} /><h3>Workspace health</h3><b>Excellent</b><p>Your revenue distribution is on track this month.</p></div></div></> }

export default App
