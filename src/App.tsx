import { useMemo, useState, type ReactNode } from 'react'
import {
  ArrowUpRight, BarChart3, Bell, BriefcaseBusiness, Calculator, CalendarDays,
  ChevronDown, CircleDollarSign, Clock3, Download, FileBarChart, FileText,
  LayoutDashboard, Menu, Moon, MoreHorizontal, PackagePlus, PanelLeftClose,
  Plus, Search, Settings, ShieldCheck, Sun, TrendingUp, UserRound,
  UsersRound, WalletCards, X, Zap,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

type Page = 'Dashboard' | 'New Project' | 'Projects' | 'Calculator' | 'Team Management' | 'Reports' | 'Analytics' | 'Settings'

const navGroups = [
  { label: 'Workspace', items: [['Dashboard', LayoutDashboard], ['New Project', PackagePlus], ['Projects', BriefcaseBusiness], ['Calculator', Calculator]] },
  { label: 'Manage', items: [['Team Management', UsersRound], ['Reports', FileBarChart], ['Analytics', BarChart3]] },
  { label: 'System', items: [['Settings', Settings]] },
] as const

const monthlyRevenue = [
  { month: 'Jan', revenue: 42000 }, { month: 'Feb', revenue: 53000 }, { month: 'Mar', revenue: 48000 },
  { month: 'Apr', revenue: 71000 }, { month: 'May', revenue: 68000 }, { month: 'Jun', revenue: 83000 },
  { month: 'Jul', revenue: 97000 }, { month: 'Aug', revenue: 118000 }, { month: 'Sep', revenue: 108000 },
  { month: 'Oct', revenue: 128000 }, { month: 'Nov', revenue: 141000 }, { month: 'Dec', revenue: 158000 },
]
const departmentData = [
  { name: 'Company', value: 10, amount: '₹74.4k', color: '#2563eb' },
  { name: 'Sales', value: 30, amount: '₹223.2k', color: '#8b5cf6' },
  { name: 'Technical', value: 55, amount: '₹409.2k', color: '#14b8a6' },
  { name: 'Video', value: 5, amount: '₹37.2k', color: '#f59e0b' },
]
const projects = [
  { id: 'ADV-24091', client: 'Northstar Labs', project: 'E-commerce Platform', type: 'Web Application', amount: 42000, date: 'Jul 28, 2024', status: 'In progress', initials: 'NL', tone: 'blue' },
  { id: 'ADV-24088', client: 'Cedar & Co.', project: 'Brand identity system', type: 'Branding', amount: 18500, date: 'Jul 24, 2024', status: 'Completed', initials: 'CC', tone: 'violet' },
  { id: 'ADV-24083', client: 'Mosaic Health', project: 'Patient portal redesign', type: 'UI/UX Design', amount: 28000, date: 'Jul 19, 2024', status: 'In progress', initials: 'MH', tone: 'teal' },
  { id: 'ADV-24077', client: 'Orbit Finance', project: 'Product launch video', type: 'Video Production', amount: 32500, date: 'Jul 12, 2024', status: 'Pending', initials: 'OF', tone: 'orange' },
]

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`
const compact = (value: number) => value >= 100000 ? `₹${(value / 100000).toFixed(2)}L` : money(value)

function App() {
  const [page, setPage] = useState<Page>('Dashboard')
  const [dark, setDark] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)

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
          {navGroups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(([label, Icon]) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => { setPage(label); setMobileNav(false) }}><Icon size={17} /><span>{label}</span>{label === 'Projects' && <em>12</em>}</button>)}</div>)}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><ShieldCheck size={17} /><div><b>All systems operational</b><span>Data synced just now</span></div></div><div className="profile"><div className="profile-avatar">AS</div><div><b>Arjun Sharma</b><span>Administrator</span></div><MoreHorizontal size={18} /></div></div>
      </aside>
      <main className="main">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>{page}</b></div><div className="top-actions"><div className="search"><Search size={16} /><input placeholder="Search anything..." /><kbd>⌘ K</kbd></div><button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={18} /> : <Moon size={18} />}</button><div className="notification-wrap"><button className="icon-button" onClick={() => setShowNotifications(!showNotifications)}><Bell size={18} /><i /></button>{showNotifications && <div className="notification-popover"><b>Notifications</b><p><span className="dot blue-dot" />New payment received from Northstar Labs</p><p><span className="dot green-dot" />Monthly report is ready to view</p></div>}</div><div className="top-avatar">AS</div></div></header>
        <div className="content">{page === 'Dashboard' ? <Dashboard onNew={() => setPage('New Project')} /> : page === 'New Project' || page === 'Calculator' ? <CalculatorPage mode={page} onBack={() => setPage('Dashboard')} /> : page === 'Projects' ? <ProjectsPage onNew={() => setPage('New Project')} /> : <PlaceholderPage page={page} onNew={() => setPage('New Project')} />}</div>
      </main>
    </div>
  )
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ onNew }: { onNew: () => void }) {
  const kpis = [
    ['Total revenue', '₹7,44,000', '+18.4%', CircleDollarSign, 'blue', 'vs last month'],
    ['Active projects', '12', '+3', BriefcaseBusiness, 'violet', 'this month'],
    ['Company earnings', '₹74,400', '+12.8%', WalletCards, 'indigo', '10% share'],
    ['Sales earnings', '₹2,23,200', '+21.6%', TrendingUp, 'purple', '30% share'],
    ['Technical earnings', '₹4,09,200', '+16.2%', Zap, 'teal', '55% share'],
    ['Video team earnings', '₹37,200', '+8.9%', Zap, 'orange', '5% share'],
    ['Referral commission', '₹37,200', '+8.9%', UsersRound, 'orange', 'paid this year'],
    ['Monthly revenue', '₹1,58,000', '+12.1%', CalendarDays, 'blue', 'this month'],
  ] as const
  return <><PageHeader eyebrow="Tuesday, July 30, 2024" title="Good morning, Arjun" description="Here's what's happening with your work share today." action={<button className="primary-button" onClick={onNew}><Plus size={17} /> New project</button>} />
    <section className="kpi-grid">{kpis.map(([label, value, growth, Icon, color, note]) => <div className="kpi-card" key={label}><div className={`kpi-icon ${color}`}><Icon size={18} /></div><div className="kpi-label">{label}<span className="kpi-more">•••</span></div><div className="kpi-value">{value}</div><div className="kpi-foot"><span className="positive"><ArrowUpRight size={14} />{growth}</span><span>{note}</span></div></div>)}</section>
    <section className="dashboard-grid"><div className="panel revenue-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><span>Monthly revenue performance</span></div><button className="select-button">This year <ChevronDown size={14} /></button></div><div className="chart-legend"><span><i className="legend-dot blue-dot" />Revenue</span><b>₹7,44,000 <small>+18.4%</small></b></div><div className="area-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthlyRevenue} margin={{ top: 12, right: 4, left: -20, bottom: 0 }}><defs><linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.2} /><stop offset="100%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={v => `₹${v / 1000}k`} /><Tooltip formatter={(value) => [money(Number(value)), 'Revenue']} contentStyle={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--panel)', color: 'var(--text)' }} /><Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2.5} fill="url(#revenueGradient)" /></AreaChart></ResponsiveContainer></div></div>
      <div className="panel department-panel"><div className="panel-heading"><div><h2>Department earnings</h2><span>Distribution across teams</span></div><button className="more-button"><MoreHorizontal size={18} /></button></div><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={departmentData} innerRadius={63} outerRadius={88} paddingAngle={3} dataKey="value" stroke="none">{departmentData.map(d => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip formatter={(value) => [`${value}%`, 'Share']} /></PieChart></ResponsiveContainer><div className="donut-center"><b>₹744k</b><span>Total pool</span></div></div><div className="department-list">{departmentData.map(d => <div key={d.name}><span><i style={{ background: d.color }} />{d.name}</span><b>{d.amount} <small>{d.value}%</small></b></div>)}</div></div></section>
    <section className="bottom-grid"><div className="panel projects-panel"><div className="panel-heading"><div><h2>Recent projects</h2><span>Latest work share activity</span></div><button className="text-button">View all <ArrowUpRight size={15} /></button></div><ProjectTable compact /></div><div className="panel payments-panel"><div className="panel-heading"><div><h2>Upcoming payments</h2><span>Next 30 days</span></div><CalendarDays size={18} className="muted-icon" /></div><div className="payment-list"><Payment name="Northstar Labs" desc="Milestone 2 · Web app" amount="₹21,000" date="Tomorrow" tone="blue" /><Payment name="Mosaic Health" desc="Final payment · UI/UX" amount="₹14,000" date="Aug 04" tone="teal" /><Payment name="Orbit Finance" desc="Initial deposit · Video" amount="₹16,250" date="Aug 12" tone="orange" /></div><button className="full-button">View payment schedule <ArrowUpRight size={15} /></button></div></section>
  </>
}

function Payment({ name, desc, amount, date, tone }: { name: string; desc: string; amount: string; date: string; tone: string }) { return <div className="payment"><div className={`company-avatar ${tone}`}>{name.split(' ').map(x => x[0]).join('')}</div><div className="payment-info"><b>{name}</b><span>{desc}</span></div><div className="payment-amount"><b>{amount}</b><span><Clock3 size={12} />{date}</span></div></div> }

function ProjectTable({ compact = false }: { compact?: boolean }) {
  return <div className="table-scroll"><table><thead><tr><th>Project</th><th>Client</th><th>Amount</th><th>Distribution</th><th>Status</th>{!compact && <th>Actions</th>}</tr></thead><tbody>{projects.map(p => <tr key={p.id}><td><div className="project-cell"><div className={`company-avatar ${p.tone}`}>{p.initials}</div><div><b>{p.project}</b><span>{p.id} · {p.type}</span></div></div></td><td>{p.client}</td><td><b>{money(p.amount)}</b></td><td><div className="mini-distribution"><i style={{ width: '10%' }} /><i style={{ width: '30%' }} /><i style={{ width: '60%' }} /></div><span>10 · 30 · 60</span></td><td><span className={`status ${p.status.toLowerCase().replace(' ', '-')}`}><i />{p.status}</span></td>{!compact && <td><button className="row-action"><MoreHorizontal size={17} /></button></td>}</tr>)}</tbody></table></div>
}

function ProjectsPage({ onNew }: { onNew: () => void }) { return <><PageHeader eyebrow="Workspace / Projects" title="Projects" description="Track every project, payout, and revenue distribution." action={<button className="primary-button" onClick={onNew}><Plus size={17} /> New project</button>} /><div className="toolbar"><div className="search table-search"><Search size={16} /><input placeholder="Search projects..." /></div><button className="filter-button">All statuses <ChevronDown size={14} /></button><button className="filter-button"><Download size={15} /> Export</button></div><div className="panel all-projects-panel"><ProjectTable /></div></> }

function CalculatorPage({ mode, onBack }: { mode: Page; onBack: () => void }) {
  const [amount, setAmount] = useState(30000); const [referral, setReferral] = useState(true); const [videoEnabled, setVideoEnabled] = useState(false); const [videoCost, setVideoCost] = useState(10000)
  const allocations = useMemo(() => { const company = amount * .1; const referralValue = referral ? amount * .1 : 0; const sales = amount * (referral ? .25 : .3); const technicalAllocation = amount * (referral ? .55 : .6); const video = videoEnabled ? Math.min(videoCost, technicalAllocation) : 0; return { company, referralValue, sales, technicalAllocation, video, technical: technicalAllocation - video } }, [amount, referral, videoEnabled, videoCost])
  return <><PageHeader eyebrow={mode === 'New Project' ? 'Workspace / New project' : 'Workspace / Calculator'} title={mode === 'New Project' ? 'Create a new project' : 'Live calculator'} description={mode === 'New Project' ? 'Set up a project and preview the revenue split before saving.' : 'Model project distributions instantly with the rules that power Advantrix.'} action={mode === 'New Project' ? <button className="secondary-button" onClick={onBack}>Save as draft</button> : undefined} /><div className="calculator-layout"><div className="panel form-panel"><div className="form-section"><div className="section-title"><div><h2>Project details</h2><span>Core information about this engagement</span></div><span className="step">01</span></div><div className="field-grid"><label>Client name<input placeholder="e.g. Northstar Labs" /></label><label>Company name<input placeholder="e.g. Northstar Labs Pvt. Ltd." /></label><label>Contact number<input placeholder="+91 98765 43210" /></label><label>Email address<input placeholder="hello@company.com" type="email" /></label><label className="wide">Project name<input placeholder="e.g. E-commerce platform redesign" /></label><label>Project value (₹)<div className="money-input"><span>₹</span><input value={amount} onChange={e => setAmount(Number(e.target.value) || 0)} /></div></label><label>Project date<input type="date" defaultValue="2024-07-30" /></label></div></div><div className="form-section"><div className="section-title"><div><h2>Project type</h2><span>Select all services included in this project</span></div></div><div className="type-chips">{['Website Development', 'Web Application', 'Mobile App', 'Branding', 'UI/UX', 'SEO', 'Digital Marketing', 'Video Production'].map((type, i) => { const selected = i < 2 || (type === 'Video Production' && videoEnabled); return <button className={`type-chip ${selected ? 'selected' : ''}`} key={type} onClick={() => type === 'Video Production' && setVideoEnabled(!videoEnabled)}><span>{selected ? '✓' : '+'}</span>{type}</button> })}</div></div><div className="form-section"><div className="section-title"><div><h2>Referral project?</h2><span>Split commission equally from sales and technical</span></div><button className={`toggle ${referral ? 'on' : ''}`} onClick={() => setReferral(!referral)}><i /></button></div>{referral && <div className="referral-fields"><label>Referral person name<input placeholder="e.g. Priya Mehta" /></label><label>Referral type<select defaultValue="External"><option>External</option><option>Internal</option></select></label><label>Commission<input value="10%" readOnly /></label></div>}</div><div className="form-section"><div className="section-title"><div><h2>Video production</h2><span>Deduct production costs from technical allocation</span></div><span className="soft-badge">Optional</span></div><div className="video-row"><label>Video production cost (₹)<div className="money-input"><span>₹</span><input value={videoCost} onChange={e => setVideoCost(Number(e.target.value) || 0)} /></div></label><div className="video-hint"><Zap size={16} /><span>{videoEnabled ? <>Video Production is selected above<br /><b>Max available: {money(allocations.technicalAllocation)}</b></> : <>Select Video Production to apply this cost<br /><b>Max available: {money(allocations.technicalAllocation)}</b></>}</span></div></div>{videoEnabled && videoCost > allocations.technicalAllocation && <div className="error-message">Video Production Cost cannot exceed Technical Team allocation.</div>}</div></div><div className="panel preview-panel"><div className="preview-head"><div><div className="eyebrow">Live preview</div><h2>Revenue distribution</h2></div><span className="live-dot"><i />Live</span></div><div className="preview-total"><span>Invoice total</span><b>{money(amount)}</b></div><div className="allocation-list"><Allocation name="Company" amount={allocations.company} percent={10} color="blue" /><Allocation name="Sales team" amount={allocations.sales} percent={referral ? 25 : 30} color="violet" /><Allocation name="Technical team" amount={allocations.technical} percent={referral ? 55 : 60} color="teal" /><Allocation name="Video team" amount={allocations.video} percent={amount ? Math.round(allocations.video / amount * 100) : 0} color="orange" /><Allocation name="Referral partner" amount={allocations.referralValue} percent={referral ? 10 : 0} color="pink" /></div><div className="total-check"><span><ShieldCheck size={15} />Total distribution</span><b>{money(allocations.company + allocations.sales + allocations.technical + allocations.video + allocations.referralValue)}</b></div><button className="primary-button wide-button"><PackagePlus size={17} /> Create project</button><p className="preview-note">Shares are calculated using your workspace rules.<br />You can edit these in Settings.</p></div></div></>
}

function Allocation({ name, amount, percent, color }: { name: string; amount: number; percent: number; color: string }) { return <div className="allocation"><div className="allocation-top"><span><i className={`allocation-dot ${color}`} />{name}</span><b>{money(amount)}</b></div><div className="progress-track"><div className={`progress-fill ${color}`} style={{ width: `${percent}%` }} /></div><small>{percent}% share</small></div> }

function PlaceholderPage({ page, onNew }: { page: Page; onNew: () => void }) { const titles: Record<string, string> = { 'Team Management': 'Team management', Reports: 'Reports', Analytics: 'Analytics', Settings: 'Settings' }; return <><PageHeader eyebrow={`Workspace / ${page}`} title={titles[page]} description="A clear view of your business performance, ready when you need it." action={page === 'Reports' ? <button className="primary-button"><Download size={17} /> Export report</button> : undefined} /><div className="placeholder-grid"><div className="panel empty-state"><div className="empty-icon"><FileText size={24} /></div><h2>{page === 'Analytics' ? 'Your analytics are coming together' : `${titles[page]} is ready to configure`}</h2><p>Connect your workspace data to unlock detailed insights and streamlined controls.</p>{page === 'Team Management' && <button className="primary-button" onClick={onNew}><Plus size={17} /> Add team member</button>}</div><div className="panel insight-card"><TrendingUp size={20} /><h3>Workspace health</h3><b>Excellent</b><p>Your revenue distribution is on track this month.</p></div></div></> }

export default App
