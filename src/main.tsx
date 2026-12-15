import { Component, useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity, Bell, CalendarDays, ChevronRight, ClipboardCheck, ClipboardPlus, FileText,
  LayoutDashboard, LifeBuoy, LogOut, Menu, MessageCircle, Moon, Settings2, ShieldCheck, Stethoscope, Sun, Users, X,
} from './icons.tsx'
import type { IconComponent } from './icons.tsx'
import type { Role, Session, User, Workspace } from '../shared/types.ts'
import { api, RequestError, setViewer } from './api.ts'
import type { Action } from './api.ts'
import { AuthView } from './auth-view.tsx'
import { AdminOverview, DoctorOverview, PatientOverview } from './overview.tsx'
import type { Navigate } from './overview.tsx'
import { AppointmentsPage } from './appointments.tsx'
import { FindDoctors, RecordsPage, CarePage } from './patient.tsx'
import { PatientsPage } from './clinical.tsx'
import { MessagesPage, Notifications, SettingsPage, SupportPage } from './shared-pages.tsx'
import { AccountsPage, AdminSettings, AuditPage, ComplaintsPage, CredentialsPage } from './admin.tsx'
import { Avatar, Brand, Button, ErrorLine, Feedback, Loading } from './ui.tsx'
import './styles.css'

type Page = { id: string; label: string; icon: IconComponent }
const overview: Page = { id: 'overview', label: 'Overview', icon: LayoutDashboard }
const appointment: Page = { id: 'appointments', label: 'Appointments', icon: CalendarDays }
const messages: Page = { id: 'messages', label: 'Messages', icon: MessageCircle }
const notifications: Page = { id: 'notifications', label: 'Notifications', icon: Bell }
const navigation: Record<Role, { main: Page[]; account: Page[] }> = {
  patient: { main: [overview, appointment, { id: 'find', label: 'Find an oncologist', icon: Stethoscope },
    { id: 'records', label: 'Medical records', icon: FileText }, { id: 'care', label: 'Treatment plan', icon: ClipboardPlus }, messages, notifications],
    account: [{ id: 'settings', label: 'Profile & privacy', icon: Settings2 }, { id: 'support', label: 'Help & support', icon: LifeBuoy }] },
  doctor: { main: [overview, { id: 'patients', label: 'Patients', icon: Users }, appointment, messages, notifications],
    account: [{ id: 'settings', label: 'Professional profile', icon: Settings2 }, { id: 'support', label: 'Help & support', icon: LifeBuoy }] },
  admin: { main: [overview,{ id: 'credentials', label: 'Credential reviews', icon: ClipboardCheck },
    { id: 'accounts', label: 'User accounts', icon: Users }, appointment, { id: 'audit', label: 'Audit log', icon: Activity },
    { id: 'complaints', label: 'Support cases', icon: LifeBuoy }, notifications],
    account: [{ id: 'settings', label: 'Demo settings', icon: Settings2 }] },
}
const roles = { patient: 'Patient', doctor: 'Oncologist', admin: 'Administrator' }
const current = () => window.location.hash.slice(1) || 'overview'
type WorkspaceResponse = Workspace & { viewer: number }
type FeedbackState = { text: string; success: boolean }

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [data, setData] = useState<Workspace | null>(null)
  const [loadError, setLoadError] = useState('')
  const [revision, setRevision] = useState(0)
  const [page, setPage] = useState(current)
  const [menu, setMenu] = useState(false)
  const [theme, setTheme] = useState(() => localStorage.getItem('tiba-theme') === 'dark' ? 'dark' : 'light')
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const request = useRef(0)
  const writing = useRef(false)
  const actor = session?.user?.id
  const refresh = useCallback(async () => {
    const version = ++request.current
    try {
      const latest = await api<Session>('/auth/session')
      const workspace = latest.user ? await api<WorkspaceResponse>('/workspace') : null
      if (version !== request.current) return
      if (workspace && workspace.viewer !== latest.user?.id) return
      setViewer(latest.user?.id)
      setSession(latest)
      setData(workspace)
      setLoadError('')
      setRevision(value => value + 1)
    } catch (error) {
      if (version !== request.current) return
      if (error instanceof RequestError && error.status === 401) {
        setViewer()
        setData(null)
        setSession(previous => previous && { ...previous, user: null })
      } else setLoadError(error instanceof Error ? error.message : 'The portal could not load.')
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    if (!actor) return
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 25_000)
    const onFocus = () => { void refresh() }
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [actor, refresh])
  useEffect(() => {
    const onHash = () => { setPage(current()); setMenu(false); window.scrollTo(0,0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('tiba-theme',theme) }, [theme])
  useEffect(() => {
    if (!feedback) return
    const timeout = window.setTimeout(() => setFeedback(null), feedback.success ? 4200 : 8000)
    return () => window.clearTimeout(timeout)
  }, [feedback])
  const navigate: Navigate = target => {
    if (page !== target) window.location.hash = target
    setPage(target)
    setMenu(false)
  }

  const act: Action = async (work, success) => {
    if (writing.current) return false
    writing.current = true
    try {
      await work()
      await refresh()
      setFeedback({ text: success, success: true })
      return true
    } catch (error) {
      const text = error instanceof Error ? error.message : 'The portal could not complete this action.'
      if (error instanceof RequestError && (error.status === 401 || error.status === 409)) await refresh()
      if (document.querySelector('dialog[open]')) window.dispatchEvent(new CustomEvent('tiba-form-error', { detail: text }))
      else setFeedback({ text, success: false })
      return false
    } finally { writing.current = false }
  }

  if (!session) return <main className="splash"><Brand/>{loadError ? <><ErrorLine text={loadError}/><Button onClick={() => void refresh()}>Retry</Button></> : <Loading/>}</main>
  if (!session.user) return <AuthView session={session} onSession={latest => {
    setViewer(latest.user?.id)
    setSession(latest); setData(null); setFeedback(null); setLoadError(''); navigate('overview'); void refresh()
  }}/>
  const user = session.user
  const restricted = user.role === 'doctor' && (data?.role !== 'doctor' || data.profile.status !== 'verified')
  const nav = restricted ? { main: [overview, notifications], account: navigation.doctor.account } : navigation[user.role]
  const [pageId, section] = page.split('/')
  const active = [...nav.main,...nav.account].find(item => item.id === pageId) ?? overview
  const unread = data?.notices.filter(item => !item.read_at).length ?? 0
  const renderNav = (items: Page[]) => items.map(({ id, label, icon: Icon }) => <button key={id} aria-current={id === active.id ? 'page' : undefined}
    className={'nav-item ' + (id === active.id ? 'selected' : '')} onClick={() => navigate(id)}><Icon size={19} strokeWidth={1.85}/><span>{label}</span>
    {id === 'notifications' && unread > 0 && <span className="nav-badge">{unread}</span>}</button>)
  return <div className="workspace">
    <a href="#workspace-main" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('workspace-main')?.focus() }}>Skip to content</a>
    {menu && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMenu(false)}/>}
    <aside className={'sidebar ' + (menu ? 'mobile-open' : '')}>
      <div className="sidebar-top"><Brand/><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMenu(false)}><X size={21}/></button></div>
      <nav className="side-nav" aria-label="Main navigation">
        <div><h2>WORKSPACE</h2>{renderNav(nav.main)}</div>
        <div><h2>ACCOUNT</h2>{renderNav(nav.account)}</div>
      </nav>
      <div className="sidebar-end">
        <div className="demo-foot"><ShieldCheck size={19}/><div><strong>Demo environment</strong><small>{session.demoLabel}</small></div></div>
        <button className="nav-item sign-out" onClick={async () => {
          try { await api('/auth/logout','POST'); await refresh(); navigate('overview') }
          catch (error) { setFeedback({ text: error instanceof Error ? error.message : 'Could not sign out.', success: false }) }
        }}><LogOut size={19}/><span>Sign out</span></button>
      </div>
    </aside>
    <div className="workspace-body">
      <header className="topbar">
        <div className="crumbs"><button className="icon-button menu-button" aria-label="Open navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={23}/></button>
          <span>{roles[user.role]} portal</span><ChevronRight size={15}/><strong>{active.label}</strong></div>
        <div className="top-actions">
          <button className="icon-button theme-toggle" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={20}/> : <Moon size={19}/>}</button>
          <button className="icon-button top-notices" aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'} onClick={() => navigate('notifications')}><Bell size={20}/>{unread > 0 && <i/>}</button>
          <span className="top-divider"/>
          <button className="user-button" onClick={() => navigate('settings')} aria-label="Open profile settings"><Avatar name={user.name}/><span><strong>{user.name}</strong><small>{roles[user.role]} account</small></span></button>
        </div>
      </header>
      <main id="workspace-main" className="main-content" tabIndex={-1}>
        {loadError && <div className="callout"><ErrorLine text={loadError}/><Button kind="secondary" onClick={() => void refresh()}>Retry</Button></div>}
        {data && data.role === user.role ? <div className="portal-page" key={user.id + ':' + page}>
          <PageContent page={active.id} section={section} data={data} user={user} navigate={navigate} act={act} revision={revision}/>
        </div> : !loadError && <Loading/>}
      </main>
    </div>
    {feedback && <Feedback feedback={feedback} close={() => setFeedback(null)}/>}
  </div>
}

function PageContent({ page, section, user, data, navigate, act, revision }: {
  page: string; section?: string; user: User; data: Workspace; navigate: Navigate; act: Action; revision: number;
}) {
  if (page === 'notifications') return <Notifications notices={data.notices} act={act} navigate={navigate}/>
  if (page === 'appointments') return <AppointmentsPage user={user} data={data} act={act} revision={revision}/>
  if (data.role === 'admin') {
    if (page === 'credentials') return <CredentialsPage data={data} act={act}/>
    if (page === 'accounts') return <AccountsPage data={data} act={act}/>
    if (page === 'audit') return <AuditPage data={data}/>
    if (page === 'complaints') return <ComplaintsPage data={data} act={act}/>
    if (page === 'settings') return <AdminSettings data={data} act={act}/>
    return <AdminOverview data={data} navigate={navigate}/>
  }
  if (page === 'messages') return <MessagesPage data={data} user={user} act={act} revision={revision}/>
  if (page === 'settings') return <SettingsPage data={data} user={user} act={act}/>
  if (page === 'support') return <SupportPage data={data} act={act}/>
  if (data.role === 'doctor') return page === 'patients' ? <PatientsPage data={data} user={user} act={act} revision={revision}/> : <DoctorOverview data={data} user={user} navigate={navigate}/>
  if (page === 'find') return <FindDoctors data={data} act={act} revision={revision}/>
  if (page === 'records') return <RecordsPage data={data} act={act}/>
  if (page === 'care') return <CarePage data={data} act={act} section={section}/>
  return <PatientOverview data={data} user={user} navigate={navigate}/>
}

class AppError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <main className="splash"><Brand/><ErrorLine text="The portal could not display this page."/><Button onClick={() => window.location.reload()}>Reload portal</Button></main> : this.props.children
  }
}
createRoot(document.getElementById('root')!).render(<AppError><App/></AppError>)
