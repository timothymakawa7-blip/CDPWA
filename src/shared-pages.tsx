import { useState } from 'react'
import { Bell, LifeBuoy, LockKeyhole, MessageCircle, Send, ShieldCheck } from './icons.tsx'
import type { DoctorWorkspace, Message, Notice, PatientWorkspace, User } from '../shared/types.ts'
import { credentialFields } from '../shared/catalog.ts'
import { api, useResource } from './api.ts'
import { attachmentProblem, profileBody, ProfileFiles } from './profile-files.tsx'
import { RecordsList } from './patient.tsx'
import type { Action } from './api.ts'
import type { Navigate } from './overview.tsx'
import { Avatar, Badge, Button, DoctorFields, Empty, ErrorLine, Field, Form, Header, Loading, Panel, PatientFields, Select, dateLabel, formText } from './ui.tsx'

export function Notifications({ notices, act, navigate }: { notices: Notice[]; act: Action; navigate: Navigate }) {
  return <>
    <Header title="Notifications" description="Appointment changes, care updates, and account activity." action={notices.some(item => !item.read_at) &&
      <Button kind="secondary" onClick={() => void act(() => api('/notifications/all','PATCH'), 'Notifications marked as read.')}>Mark all read</Button>}/>
    <Panel title="Your updates">{notices.length ? <div className="simple-list">{notices.map(item =>
      <div className="simple-row" key={item.id}><span className={'icon-box ' + (item.read_at ? 'neutral' : 'green')}><Bell size={19}/></span>
        <div className="row-main"><strong>{item.title}</strong><small>{item.body}</small><small>{dateLabel(item.created_at)}</small></div>
        {!item.read_at && <Badge status="active" label="New"/>}
        <Button kind="quiet" onClick={async () => {
          if (!item.read_at && !await act(() => api('/notifications/' + item.id,'PATCH'), 'Notification marked as read.')) return
          navigate(item.destination)
        }}>Open</Button>
      </div>)}</div> : <Empty title="No notifications yet" icon={<Bell size={20}/>}/>}</Panel>
  </>
}

export function MessagesPage({ data, user, act, revision }: { data: PatientWorkspace | DoctorWorkspace; user: User; act: Action; revision: number }) {
  const [contact, setContact] = useState<number | null>(null)
  const selected = data.contacts.find(item => item.id === contact) ?? data.contacts[0]
  const messages = useResource<Message[]>(selected ? '/messages/' + selected.id : null, revision)
  return <>
    <Header title="Messages" description="Send an in-app message to someone in your active care team."/>
    {!selected ? <Panel><Empty title="No active conversations" icon={<MessageCircle size={21}/>}>Messages become available when a care relationship is established.</Empty></Panel> :
      <div className="messages-layout">
        <Panel title="Conversations" className="contacts-list">
          {data.contacts.map(item => <button className={'contact ' + (item.id === selected.id ? 'selected' : '')} aria-pressed={item.id === selected.id} key={item.id} onClick={() => setContact(item.id)}>
            <Avatar name={item.name}/><span>{item.name}</span>
          </button>)}
        </Panel>
        <Panel title={selected.name} subtitle="Private in-app conversation" action={<LockKeyhole size={18}/>} className="conversation">
          {messages.error ? <ErrorLine text={messages.error}/> : !messages.value ? <Loading/> : !messages.value.length ? <Empty title="Start a conversation" icon={<MessageCircle size={20}/>}/> :
          <div className="thread">{messages.value.map(item => <div className={'message ' + (item.sender_id === user.id ? 'sent' : '')} key={item.id}>
            <p>{item.body}</p><small>{dateLabel(item.created_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>
          </div>)}</div>}
          <Form key={selected.id} className="message-form" resetOnSuccess onSubmit={form => act(() => api('/messages/' + selected.id,'POST',{ body: formText(form,'body') }), 'Message sent.')}>{busy => <>
            <Field label="Your message"><textarea name="body" rows={2} maxLength={2500} required placeholder="Write a message…"/></Field><Button type="submit" disabled={busy}><Send size={16}/> Send</Button>
          </>}</Form>
        </Panel>
      </div>}
  </>
}

function ProfessionalProfile({ data, user, act }: { data: DoctorWorkspace; user: User; act: Action }) {
  const { profile } = data
  const [files, setFiles] = useState<File[]>([])
  const [missingProof, setMissingProof] = useState(false)
  const requiresUpload = !profile.credential_documents.length || profile.status === 'rejected'
  const suspended = profile.status === 'suspended'
  const fileError = attachmentProblem(files)

  async function saveProfile(form: FormData) {
    const saved = { ...profile, name: user.name }
    const changed = credentialFields.some(field => formText(form, field).trim() !== saved[field])
    if (suspended || fileError) return false
    if (!files.length && (requiresUpload || changed)) {
      setMissingProof(true)
      return false
    }
    const body = profileBody(form, files, { reviewId: profile.review_id })
    const message = files.length ? 'Credentials submitted for review.' : 'Profile saved.'
    const savedProfile = await act(() => api('/profile', 'PATCH', body), message)
    if (savedProfile) { setFiles([]); setMissingProof(false) }
    return savedProfile
  }

  return <>
    <Header title="Professional profile" description="An administrator records simulated Ministry of Health confirmation before clinical access opens."/>
    <Panel title="Credential review" action={<Badge status={profile.status} label={profile.status === 'verified' ? 'Demo verified' : undefined}/>}>
      <div className="panel-body">
        {suspended ? <p>Clinical access is suspended. Contact an administrator through Help &amp; support.</p>
          : requiresUpload ? <p>Upload your registration and qualification documents below to request review.</p>
          : profile.status === 'pending' && <p>Your documents are awaiting review.</p>}
        {profile.confirmation_reference && <p><strong>Demo confirmation reference</strong> {profile.confirmation_reference}</p>}
        {profile.review_note && <p><strong>Reviewer’s note</strong> {profile.review_note}</p>}
      </div>
      {profile.credential_documents.length > 0 && <RecordsList items={profile.credential_documents} resource="credential-documents"/>}
    </Panel>
    {!suspended && <Panel title="Professional details" subtitle="Changing your credentials or submitting new files pauses clinical access until approval.">
      <Form className="panel-body form-limit" onSubmit={saveProfile}>{busy => <>
        <ProfileIdentity user={user}/>
        <DoctorFields data={profile}/>
        <ProfileFiles label="Professional credentials" required={requiresUpload} busy={busy} files={files}
          onChange={next => { setFiles(next); setMissingProof(false) }}
          error={fileError || (missingProof ? 'Attach proof of your updated credentials before saving.' : '')}
          hint="Attach a complete set of documents when changing your name, county, specialty, hospital, registration or qualifications."/>
        <div><Button type="submit" disabled={busy || !!fileError}>{busy ? 'Saving…' : requiresUpload || files.length ? 'Submit for review' : 'Save profile'}</Button></div>
      </>}</Form>
    </Panel>}
  </>
}

function ProfileIdentity({ user }: { user: User }) {
  return <div className="form-grid"><Field label="Full name"><input name="name" defaultValue={user.name} minLength={2} maxLength={100} required/></Field>
    <Field label="Email address"><input type="email" value={user.email} readOnly/></Field></div>
}

export function SettingsPage({ data, user, act }: { data: PatientWorkspace | DoctorWorkspace; user: User; act: Action }) {
  if (data.role === 'doctor') return <ProfessionalProfile key={data.profile.review_id} data={data} user={user} act={act}/>
  return <>
    <Header title="Profile & privacy" description="Update your profile and choose who can open your chart."/>
    <Panel title="Chart sharing" subtitle="A grant includes history, uploaded documents, diary entries, and the clinical timeline.">
      {data.contacts.length ? <div className="simple-list">{data.contacts.map(item => <div className="simple-row" key={item.id}>
        <span className="icon-box green"><ShieldCheck size={19}/></span><div className="row-main"><strong>{item.name}</strong><small>{item.can_share ? 'This clinician can open your chart.' : 'Chart access is turned off.'}</small></div>
        <Button kind={item.can_share ? 'secondary' : 'primary'} onClick={() => void act(() => api('/consent/' + item.id,'PUT',{ granted: !item.can_share }),
          item.can_share ? 'Chart sharing withdrawn.' : 'Chart sharing granted.')}>{item.can_share ? 'Withdraw access' : 'Grant chart access'}</Button>
      </div>)}</div> : <Empty title="No active care team to share with" icon={<ShieldCheck size={21}/>}/>}
    </Panel>
    <Panel title="Personal details" subtitle={'Privacy notice accepted ' + dateLabel(data.profile.privacy_at)}>
      <Form className="panel-body form-limit" onSubmit={form => act(() => api('/profile','PATCH',Object.fromEntries(form)), 'Profile saved.')}>{busy => <>
        <ProfileIdentity user={user}/>
        <PatientFields data={data.profile}/>
        <div><Button type="submit" disabled={busy}>Save profile</Button></div>
      </>}</Form>
    </Panel>
  </>
}
export function SupportPage({ data, act }: { data: PatientWorkspace | DoctorWorkspace; act: Action }) {
  return <>
    <Header title="Help & support" description="Send an operational complaint or request to the demo administrator."/>
    <div className="overview-grid">
      <Panel title="Contact support" subtitle="Use fictional details and keep clinical information in your chart.">
        <Form className="panel-body" resetOnSuccess onSubmit={form => act(() => api('/complaints','POST',Object.fromEntries(form)), 'Support case submitted.')}>{busy => <>
          <Field label="Category"><Select name="category">{['Access','Appointments','Privacy','Other'].map(value => <option key={value}>{value}</option>)}</Select></Field>
          <Field label="Describe the issue"><textarea name="summary" maxLength={1000} rows={4} required/></Field><Button type="submit" disabled={busy}>Submit support case</Button>
        </>}</Form>
      </Panel>
      <Panel title="Your support cases">
        {data.complaints.length ? <div className="care-entries">{data.complaints.map(item => <article key={item.id}>
          <div className="split-row"><strong>{item.category}</strong><Badge status={item.status}/></div>
          <p>{item.summary}</p>{item.response && <p><strong>Administrator response</strong><br/>{item.response}</p>}
        </article>)}</div> : <Empty title="No support cases yet" icon={<LifeBuoy size={20}/>}/>}
      </Panel>
    </div>
  </>
}
