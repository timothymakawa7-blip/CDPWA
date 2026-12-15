import { Activity, Bell, CalendarDays, ClipboardList, FileText, HeartHandshake, MessageCircle, ShieldCheck, Stethoscope, Users, Video } from './icons.tsx'
import type { ReactNode } from 'react'
import type { AdminWorkspace, Appointment, DoctorWorkspace, PatientWorkspace, User } from '../shared/types.ts'
import { methodLabels } from '../shared/catalog.ts'
import { Avatar, Badge, Button, Empty, Header, Panel, dateLabel, timeLabel } from './ui.tsx'

export type Navigate = (page: string) => void
export function upcoming(items: Appointment[]) {
  return items.filter(item => ['pending','confirmed'].includes(item.status) && item.starts_at > Date.now())
    .sort((a,b) => a.starts_at - b.starts_at)
}
function Metric({ icon, tone, label, value, description, onClick }:
  { icon: ReactNode; tone: string; label: string; value: string | number; description: string; onClick: () => void }) {
  return <button className="metric" data-tone={tone} onClick={onClick}><div className="metric-top"><span className={'icon-box ' + tone}>{icon}</span><span>{label}</span></div>
    <strong>{value}</strong><small>{description}</small></button>
}
export function AppointmentRows({ rows, perspective }: { rows: Appointment[]; perspective: 'patient' | 'doctor' | 'admin' }) {
  if (!rows.length) return <Empty title="No appointments to display" icon={<CalendarDays size={21}/>}/>
  return <div className="simple-list">{rows.map(item => <div key={item.id} className="simple-row">
    <div className="date-box"><small>{dateLabel(item.starts_at, { month: 'short' })}</small><strong>{dateLabel(item.starts_at, { day: 'numeric' })}</strong></div>
    <div className="row-main"><strong>{perspective === 'patient' ? item.doctor : perspective === 'doctor' ? item.patient : item.patient + ' · ' + item.doctor}</strong>
      <small>{methodLabels[item.method]} · {timeLabel(item.starts_at)} EAT</small></div>
    <Badge status={item.status}/>
  </div>)}</div>
}
export function PatientOverview({ data, user, navigate }: { data: PatientWorkspace; user: User; navigate: Navigate }) {
  const list = upcoming(data.appointments)
  const primary = data.assignments.find(item => item.status === 'active')
  const pending = data.assignments.find(item => item.status === 'pending')
  const unread = data.notices.filter(item => !item.read_at).length
  const next = list[0]
  const sharing = data.contacts.find(contact => contact.id === primary?.doctor_id)?.can_share
  return <>
    <Header title="Your dashboard" description="Here’s what’s happening with your care." action={<span className="date-chip"><CalendarDays size={17}/>{dateLabel(Date.now(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>}/>
    <section className="patient-hero">
      <div className="hero-content">
        <span className="hero-tag"><HeartHandshake size={16}/> YOUR CARE WORKSPACE</span>
        <h2>Welcome back, {user.name.split(' ')[0]}.</h2>
        <p>Stay close to your care team, keep track of visits,<br className="hero-break"/> and find your records in one place.</p>
        <Button onClick={() => navigate('appointments')}><CalendarDays size={17}/> View appointments</Button>
      </div>
    </section>
    <div className="metric-grid">
      <Metric icon={<CalendarDays size={20}/>} tone="green" label="Upcoming appointments" value={list.length} description={next ? 'Next on ' + dateLabel(next.starts_at, { weekday: 'short', day: 'numeric', month: 'short' }) : 'No visits scheduled'} onClick={() => navigate('appointments')}/>
      <Metric icon={<FileText size={20}/>} tone="blue" label="Medical records" value={data.records.length} description={data.records.length ? 'Available in your records' : 'Add your first document'} onClick={() => navigate('records')}/>
      <Metric icon={<Bell size={20}/>} tone="sand" label="Unread notifications" value={unread} description={unread ? 'Updates from your care team' : 'You’re all caught up'} onClick={() => navigate('notifications')}/>
    </div>
    <div className="overview-grid">
      <div className="page-stack">
        <Panel title="Upcoming appointments" subtitle="Your scheduled visits and requests" action={<Button kind="quiet" onClick={() => navigate('appointments')}>View all</Button>}>
          <AppointmentRows rows={list.slice(0,3)} perspective="patient"/>
        </Panel>
        <Panel title="Recent updates" action={<Button kind="quiet" onClick={() => navigate('notifications')}>View all</Button>}>
          {data.notices.length ? <div className="simple-list">{data.notices.slice(0,3).map(item => <button key={item.id} className="simple-row notice-row" onClick={() => navigate('notifications')}>
            <span className="icon-box green"><Bell size={17}/></span><span className="row-main"><strong>{item.title}</strong><small>{item.body}</small></span>{!item.read_at && <span className="unread-dot"/>}
          </button>)}</div> : <Empty title="No updates yet"/>}
        </Panel>
      </div>
      <div className="page-stack">
        <Panel title="Your primary oncologist" action={<span className="icon-box green"><Stethoscope size={19}/></span>}>
          {primary ? <div className="care-card">
            <div className="identity"><Avatar name={primary.doctor} size="large"/><div><strong>{primary.doctor}</strong><small>{primary.specialty}</small></div></div>
            <p>{primary.hospital} · {primary.county}</p>
            <Button kind="secondary" onClick={() => navigate('messages')} disabled={!data.contacts.some(contact => contact.id === primary.doctor_id)}><MessageCircle size={17}/> Message care team</Button>
          </div> : <Empty title={pending ? 'Request awaiting review' : 'Find your care team'} icon={<HeartHandshake size={20}/>}><Button kind="secondary" onClick={() => navigate('find')}>Find an oncologist</Button></Empty>}
        </Panel>
        <div className="privacy-card"><ShieldCheck size={22}/><div><strong>{sharing ? 'Record sharing is on' : 'You control record sharing'}</strong><p>Manage who can open your chart.</p><button className="text-button" onClick={() => navigate('settings')}>Privacy settings</button></div></div>
      </div>
    </div>
  </>
}
export function DoctorOverview({ data, user, navigate }: { data: DoctorWorkspace; user: User; navigate: Navigate }) {
  const { profile } = data
  if (profile.status !== 'verified') {
    const suspended = profile.status === 'suspended'
    const needsFiles = !profile.credential_documents.length || profile.status === 'rejected'
    let title = 'Credentials under review'
    let description = 'An administrator must review your files and record the simulated Ministry of Health confirmation before you can access patient care.'
    if (suspended) {
      title = 'Clinical access suspended'
      description = 'Contact support to discuss your credential review.'
    } else if (needsFiles) {
      title = profile.status === 'rejected' ? 'Resubmit your credentials' : 'Upload your credentials'
      description = 'Add your professional registration and qualifications to your profile, then attach a PDF or photo for review.'
    }
    return <>
      <Header title="Professional credential review" description={'Welcome, ' + user.name + '.'} action={<Badge status={profile.status}/>}/>
      <div className="role-banner">
        <span className="icon-box"><ShieldCheck size={26}/></span>
        <div><h2>{title}</h2><p>{description}</p></div>
        <Button kind="secondary" onClick={() => navigate(suspended ? 'support' : 'settings')}>{suspended ? 'Contact support' : 'Professional profile'}</Button>
      </div>
      {profile.review_note && <Panel title="Review note"><p className="panel-body">{profile.review_note}</p></Panel>}
    </>
  }
  const requests = data.assignments.filter(item => item.status === 'pending')
  const list = upcoming(data.appointments)
  return <>
    <Header title="Clinical overview" description={'Welcome, ' + user.name + '.'} action={<Badge status={profile.status} label="Demo verified"/>}/>
    <div className="role-banner"><span className="icon-box"><Stethoscope size={26}/></span><div><h2>Your oncology workspace</h2>
      <p>{profile.hospital} · {profile.specialty}</p></div>
      <Button kind="secondary" onClick={() => navigate('patients')}>View patients</Button></div>
    <div className="metric-grid">
      <Metric icon={<ClipboardList size={20}/>} tone="sand" label="Pending requests" value={requests.length} description="Primary oncologist requests" onClick={() => navigate('patients')}/>
      <Metric icon={<Users size={20}/>} tone="green" label="Care relationships" value={data.contacts.length} description="Assigned and referred patients" onClick={() => navigate('patients')}/>
      <Metric icon={<CalendarDays size={20}/>} tone="blue" label="Upcoming appointments" value={list.length} description="Across your available times" onClick={() => navigate('appointments')}/>
    </div>
    <div className="overview-grid">
      <Panel title="Upcoming appointments" action={<Button kind="quiet" onClick={() => navigate('appointments')}>View all</Button>}><AppointmentRows rows={list.slice(0,4)} perspective="doctor"/></Panel>
      <Panel title="Patient requests" action={<Button kind="quiet" onClick={() => navigate('patients')}>Review</Button>}>
        {requests.length ? <div className="simple-list">{requests.slice(0,5).map(item => <div className="simple-row" key={item.id}><Avatar name={item.patient}/><div className="row-main"><strong>{item.patient}</strong><small>{dateLabel(item.created_at)}</small></div><Badge status="pending"/></div>)}</div> : <Empty title="No pending requests"/>}
      </Panel>
    </div>
  </>
}
export function AdminOverview({ data, navigate }: { data: AdminWorkspace; navigate: Navigate }) {
  const bars = ['pending','confirmed','completed','cancelled','declined'].map(status => ({ status, value: data.appointments.filter(item => item.status === status).length }))
  const max = Math.max(1, ...bars.map(bar => bar.value))
  return <>
    <Header title="System overview" description="Monitor portal access, credential reviews, and appointment activity."/>
    <div className="role-banner"><span className="icon-box"><ShieldCheck size={26}/></span><div><h2>Administration workspace</h2><p>Manage demo operations and review system activity.</p></div><Button kind="secondary" onClick={() => navigate('credentials')}>Credential review</Button></div>
    <div className="metric-grid four">
      <Metric icon={<Users size={20}/>} tone="green" label="Active patients" value={data.counts.patients} description="Enabled patient accounts" onClick={() => navigate('accounts')}/>
      <Metric icon={<Stethoscope size={20}/>} tone="blue" label="Demo-verified clinicians" value={data.counts.verified} description="Active professional accounts" onClick={() => navigate('credentials')}/>
      <Metric icon={<ClipboardList size={20}/>} tone="sand" label="Pending reviews" value={data.counts.pending} description="Credential submissions" onClick={() => navigate('credentials')}/>
      <Metric icon={<Video size={20}/>} tone="green" label="Upcoming appointments" value={data.counts.appointments} description="Pending or confirmed" onClick={() => navigate('appointments')}/>
    </div>
    <div className="overview-grid">
      <Panel title="Appointment activity" subtitle="Bookings by current status"><div className="chart" aria-label="Appointment counts by status">{bars.map(bar => <div className="bar-row" key={bar.status}>
        <span>{bar.status}</span><progress aria-label={bar.status + ' appointments'} value={bar.value} max={max}/><strong>{bar.value}</strong>
      </div>)}</div></Panel>
      <Panel title="Recent audit events" action={<Button kind="quiet" onClick={() => navigate('audit')}>View log</Button>}>
        {data.audit.length ? <div className="simple-list">{data.audit.slice(0,4).map(event => <div className="simple-row" key={event.id}><span className="icon-box green"><Activity size={17}/></span><div className="row-main"><strong>{event.action.replaceAll('.',' · ').replaceAll('_',' ')}</strong><small>{event.actor ?? 'System'} · {dateLabel(event.created_at)}</small></div></div>)}</div> : <Empty title="No audit events"/>}
      </Panel>
    </div>
  </>
}
