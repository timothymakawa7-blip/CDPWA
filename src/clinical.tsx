import { useState } from 'react'
import { ClipboardCheck, LockKeyhole, Search, Users } from './icons.tsx'
import { demoPrescribingLabel } from '../shared/catalog.ts'
import type { Assignment, ClinicalChart, Doctor, DoctorWorkspace, User } from '../shared/types.ts'
import { api, useResource } from './api.ts'
import type { Action } from './api.ts'
import { RecordsList, TimelineViews } from './patient.tsx'
import { Avatar, Badge, Button, Dialog, Empty, ErrorLine, Field, Form, Header, Loading, Panel, Select, dateLabel, formText, today } from './ui.tsx'

const entryKinds = { consultations: 'Consultation summary', prescriptions: 'Fictional prescription', referrals: 'Specialist referral', treatments: 'Treatment calendar event' } as const
type Entry = keyof typeof entryKinds

export function PatientsPage({ data, user, act, revision }: { data: DoctorWorkspace; user: User; act: Action; revision: number }) {
  const [selected, setSelected] = useState<number | null>(null)
  const [decline, setDecline] = useState<Assignment | null>(null)
  const [query, setQuery] = useState('')
  const requests = data.assignments.filter(item => item.status === 'pending')
  const canPractice = data.profile.status === 'verified'
  if (selected && canPractice && data.contacts.some(contact => contact.id === selected && contact.can_share)) {
    return <Chart patient={selected} user={user} act={act} revision={revision} close={() => setSelected(null)}/>
  }
  const contacts = data.contacts.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <Header title="Patients" description="Review requests and open charts your patients have shared."/>
    {!canPractice ? <Panel><Empty title="Clinical tools require demo verification" icon={<LockKeyhole size={20}/>}>Review your status in Professional profile.</Empty></Panel> : <>
      <Panel title="Primary oncologist requests" subtitle="Accepting a request establishes a care relationship. The patient grants chart access separately.">
        {requests.length ? <div className="simple-list">{requests.map(request => <div key={request.id} className="simple-row">
          <Avatar name={request.patient}/><div className="row-main"><strong>{request.patient}</strong><small>Requested {dateLabel(request.created_at)}</small></div>
          <div className="actions"><Button onClick={() => void act(() => api('/assignments/' + request.id,'PATCH',{ action: 'accept' }), 'Patient request accepted.')}>Accept</Button>
            <Button kind="secondary" onClick={() => setDecline(request)}>Decline</Button></div>
        </div>)}</div> : <Empty title="No pending requests" icon={<ClipboardCheck size={20}/>}/>}
      </Panel>
      <Panel title="Your patients" subtitle="Primary and referred care relationships" action={<label className="input-with-icon"><Search size={17}/><input aria-label="Search patients" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search patients"/></label>}>
        {contacts.length ? <div className="simple-list">{contacts.map(contact => <div className="simple-row" key={contact.id}>
          <Avatar name={contact.name}/><div className="row-main"><strong>{contact.name}</strong>
            <small>{data.assignments.some(item => item.patient_id === contact.id && item.status === 'active') ? 'Primary care' : 'Specialist referral'}</small></div>
          <Badge status={contact.can_share ? 'active' : 'pending'} label={contact.can_share ? 'Chart shared' : 'Awaiting permission'}/>
          <Button kind="secondary" disabled={!contact.can_share} onClick={() => setSelected(contact.id)}>Open chart</Button>
        </div>)}</div> : <Empty title={query ? 'No patients match your search' : 'No patients in your care yet'} icon={<Users size={20}/>}/>}
      </Panel>
    </>}
    {decline && <Dialog title={'Decline request from ' + decline.patient + '?'} close={() => setDecline(null)}>
      <Form className="dialog-content" onSubmit={async form => {
        const result = await act(() => api('/assignments/' + decline.id,'PATCH',{ action: 'decline', note: formText(form,'note') }), 'Request declined.')
        if (result) setDecline(null)
        return result
      }}>{busy => <>
        <Field label="Note for the patient (optional)"><textarea name="note" rows={3} maxLength={300}/></Field>
        <Button type="submit" kind="danger" disabled={busy}>Decline request</Button>
      </>}</Form>
    </Dialog>}
  </>
}

function Chart({ patient, user, act, revision, close }: { patient: number; user: User; act: Action; revision: number; close: () => void }) {
  const chart = useResource<ClinicalChart>('/patients/' + patient + '/chart', revision)
  const [modal, setModal] = useState<Entry | null>(null)
  const [pane, setPane] = useState('timeline')
  if (chart.error) return <><Header title="Patient chart" action={<Button kind="secondary" onClick={close}>Back to patients</Button>}/><ErrorLine text={chart.error}/></>
  const data = chart.value
  return <>
    <Header title={data?.patient.name ?? 'Patient chart'} description="Fictional clinical chart shared by the patient." action={<Button kind="secondary" onClick={close}>Back to patients</Button>}/>
    {!data ? <Loading/> : <>
      <Panel title="Medical history" subtitle={data.profile.county}>
        <dl className="panel-body details">
          <div><dt>Sex</dt><dd>{data.profile.sex ?? 'Not recorded'}</dd></div>
          <div><dt>Cancer type</dt><dd>{data.profile.cancer_type}</dd></div>
          <div><dt>Background</dt><dd>{data.profile.background || 'The patient has not added a medical background.'}</dd></div>
        </dl>
      </Panel>
      <Panel title="Add to the chart" subtitle="Use fictional details for all entries.">
        <div className="panel-body actions">{(Object.keys(entryKinds) as Entry[]).map(kind => <Button kind="secondary" key={kind} onClick={() => setModal(kind)}>{entryKinds[kind]}</Button>)}</div>
      </Panel>
      <div className="tabs" aria-label="Chart views"><button className={pane === 'timeline' ? 'selected' : ''} aria-pressed={pane === 'timeline'} onClick={() => setPane('timeline')}>Clinical timeline</button><button className={pane === 'records' ? 'selected' : ''} aria-pressed={pane === 'records'} onClick={() => setPane('records')}>Authorized documents</button></div>
      {pane === 'records' ? <Panel title="Authorized documents"><RecordsList items={data.records}/></Panel> : <TimelineViews data={data} initial="consultations"/>}
      {modal && <Dialog title={entryKinds[modal]} close={() => setModal(null)}><EntryForm kind={modal} user={user} act={act} patient={patient} close={() => setModal(null)}/></Dialog>}
    </>}
  </>
}
function EntryForm({ kind, user, patient, act, close }: { kind: Entry; user: User; patient: number; act: Action; close: () => void }) {
  const specialists = useResource<Doctor[]>(kind === 'referrals' ? '/directory' : null)
  return <Form className="dialog-content" onSubmit={async form => {
    const data = Object.fromEntries(form)
    if (kind === 'referrals') data.targetId = String(data.targetId)
    const payload = kind === 'referrals' ? { ...data, targetId: Number(data.targetId) } : data
    const result = await act(() => api('/patients/' + patient + '/' + kind,'POST',payload), entryKinds[kind] + ' saved.')
    if (result) close()
    return result
  }}>{busy => <>
    {kind === 'consultations' && <>
      <Field label="Consultation summary"><textarea name="summary" rows={4} maxLength={4000} required/></Field>
      <Field label="Follow-up instructions (optional)"><textarea name="followUp" rows={3} maxLength={2500}/></Field>
    </>}
    {kind === 'prescriptions' && <>
      <div className="callout compact">{demoPrescribingLabel}</div>
      <Field label="Fictional sample item"><input name="item" maxLength={160} required placeholder="Sample item A"/></Field>
      <Field label="Demo follow-up instructions"><textarea name="instructions" rows={4} maxLength={2000} required/></Field>
    </>}
    {kind === 'referrals' && <>
      {specialists.error && <ErrorLine text={specialists.error}/>}
      <Field label="Demo-verified specialist"><Select name="targetId" required defaultValue=""><option value="" disabled>Choose a specialist</option>
        {(specialists.value ?? []).filter(item => item.id !== user.id).map(item => <option value={item.id} key={item.id}>{item.name} · {item.specialty}</option>)}</Select></Field>
      <Field label="Referral reason"><textarea name="reason" rows={4} maxLength={1200} required/></Field>
    </>}
    {kind === 'treatments' && <>
      <Field label="Event title"><input name="title" maxLength={140} required/></Field>
      <Field label="Event date"><input name="date" type="date" min={today()} required/></Field>
      <Field label="Notes (optional)"><textarea name="notes" rows={3} maxLength={1200}/></Field>
    </>}
    <Button type="submit" disabled={busy || (kind === 'referrals' && !specialists.value)}>Save to chart</Button>
  </>}</Form>
}
