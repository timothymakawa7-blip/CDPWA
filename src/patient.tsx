import { useState } from 'react'
import { BadgeCheck, CalendarDays, ClipboardPlus, Download, FileText, MapPin, Plus, Search, Star, Stethoscope, Trash2, Upload } from './icons.tsx'
import { documentTypes, maxDocumentBytes, methodLabels, regionOf, regions, specialties, demoPrescribingLabel } from '../shared/catalog.ts'
import type { Doctor, MedicalRecord, PatientWorkspace, Timeline } from '../shared/types.ts'
import { api, upload, useResource } from './api.ts'
import type { Action } from './api.ts'
import { CalendarView } from './calendar.tsx'
import { Avatar, Badge, Button, Dialog, Empty, ErrorLine, Field, Form, Header, Loading, Panel, Select, dateLabel, formText, slotLabel, today } from './ui.tsx'

const assignmentLabel: Record<string,string> = { active: 'Current primary', pending: 'Awaiting review', declined: 'Declined', closed: 'Previous primary', withdrawn: 'Withdrawn' }
const colors = ['green','blue','sand','lavender'] as const
export function FindDoctors({ data, act, revision }: { data: PatientWorkspace; act: Action; revision: number }) {
  const directory = useResource<Doctor[]>('/directory', revision)
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [method, setMethod] = useState('')
  const [availability, setAvailability] = useState('')
  const [selected, setSelected] = useState<Doctor | null>(null)
  const pending = data.assignments.find(item => item.status === 'pending')
  const active = data.assignments.find(item => item.status === 'active')
  const latest = data.assignments[0]
  const input = query.trim().toLowerCase()
  const nextTime = (doctor: Doctor) => method === 'online' ? doctor.next_online : method === 'physical' ? doctor.next_physical : doctor.next_slot
  const doctors = (directory.value ?? []).filter(doctor => (!region || regionOf(doctor.county) === region) &&
    (!specialty || doctor.specialty === specialty) && (!method || doctor.method === 'both' || doctor.method === method) &&
    (!availability || nextTime(doctor)) && [doctor.name,doctor.hospital,doctor.county,doctor.specialty].join(' ').toLowerCase().includes(input))
  const suggested = latest?.status === 'declined' ? (directory.value ?? []).filter(doctor => doctor.id !== latest.doctor_id && doctor.id !== active?.doctor_id)
    .sort((a,b) => Number(b.county === data.profile.county) - Number(a.county === data.profile.county) ||
      Number(b.specialty === latest.specialty) - Number(a.specialty === latest.specialty)).slice(0,3) : []
  return <>
    <Header title="Find an oncologist" description="Explore specialists whose fictional credentials were reviewed in this demo."/>
    {pending && <div className="callout"><div><strong>Request sent to {pending.doctor}</strong><p>Your current primary oncologist stays assigned until a new request is accepted.</p></div>
      <Button kind="secondary" onClick={() => void act(() => api('/assignments/' + pending.id, 'PATCH', { action: 'withdraw' }), 'Request withdrawn.')}>Withdraw request</Button></div>}
    {latest?.status === 'declined' && <Panel title="Suggested alternatives" subtitle={latest.doctor + ' declined your request.'}>
      {suggested.length ? <div className="suggestions">{suggested.map(doctor => <Button key={doctor.id} kind="secondary" onClick={() => setSelected(doctor)}>{doctor.name}</Button>)}</div> : <Empty title="No alternatives are available yet"/>}
    </Panel>}
    <Panel className="directory-filter"><div className="filter-grid">
      <Field label="Search specialists"><span className="input-with-icon"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, hospital, or county"/></span></Field>
      <Field label="Region"><Select value={region} onChange={event => setRegion(event.target.value)}><option value="">All regions</option>{regions.map(value => <option key={value}>{value}</option>)}</Select></Field>
      <Field label="Specialty"><Select value={specialty} onChange={event => setSpecialty(event.target.value)}><option value="">All specialties</option>{specialties.map(value => <option key={value}>{value}</option>)}</Select></Field>
      <Field label="Consultation"><Select value={method} onChange={event => setMethod(event.target.value)}><option value="">Any method</option><option value="online">Online</option><option value="physical">Hospital</option></Select></Field>
      <Field label="Availability"><Select value={availability} onChange={event => setAvailability(event.target.value)}><option value="">Any availability</option><option value="open">Has an open slot</option></Select></Field>
    </div></Panel>
    {directory.error ? <ErrorLine text={directory.error}/> : !directory.value ? <Loading/> : !doctors.length ? <Panel><Empty title="No oncologists match these filters" icon={<Search size={20}/>}/></Panel> :
      <div className="card-grid">{doctors.map((doctor,index) => { const next = nextTime(doctor); return <article className="panel doctor-card" key={doctor.id}>
        <div className="doctor-card-top"><Avatar name={doctor.name} color={colors[index % colors.length]} size="xl"/>
          <Badge status="verified" label="Demo verified"/></div>
        <h2>{doctor.name}</h2><p>{doctor.specialty}</p>
        <div className="doctor-meta"><span><MapPin size={16}/>{doctor.hospital} · {doctor.county}</span>
          <span><Stethoscope size={16}/>{methodLabels[doctor.method]}</span><span><CalendarDays size={16}/>{next ? 'Next slot ' + slotLabel(next) : 'No open slots'}</span>
          {doctor.rating !== null && <span><Star size={16}/>{doctor.rating.toFixed(1)} · {doctor.rating_count} fictional ratings</span>}</div>
        <Button kind="secondary" onClick={() => setSelected(doctor)}>View profile</Button>
      </article> })}</div>}
    <Panel title="Primary request history" subtitle="Current, pending, and past requests">
      {data.assignments.length ? <div className="simple-list">{data.assignments.map(item => <div key={item.id} className="simple-row">
        <Avatar name={item.doctor}/><div className="row-main"><strong>{item.doctor}</strong><small>{dateLabel(item.created_at)}{item.note && ' · ' + item.note}</small></div><Badge status={item.status} label={assignmentLabel[item.status]}/></div>)}</div> : <Empty title="No primary oncologist requests yet"/>}
    </Panel>
    {selected && <Dialog title={selected.name} close={() => setSelected(null)}>
      <div className="dialog-content"><div className="identity"><Avatar name={selected.name} size="large"/><div><strong>{selected.specialty}</strong><small>{selected.hospital} · {selected.county}</small></div></div>
        <div className="callout compact"><BadgeCheck size={20}/><span>Credentials reviewed by a demo administrator. Ratings are fictional.</span></div>
        <p>{selected.bio || 'No professional bio provided.'}</p><p><strong>Qualifications</strong><br/>{selected.qualifications}</p>
        {selected.rating !== null && <p>{selected.rating.toFixed(1)} out of 5 · {selected.rating_count} fictional ratings</p>}
        <p>{methodLabels[selected.method]}{selected.next_slot && ' · Next slot ' + slotLabel(selected.next_slot)}</p>
        {active && active.doctor_id !== selected.id && <p className="muted">When a new primary oncologist accepts, sharing with your previous primary ends and their future appointments are cancelled.</p>}
        <Button disabled={!!pending || active?.doctor_id === selected.id} onClick={async () => {
          if (await act(() => api('/assignments','POST',{ doctorId: selected.id }), 'Primary oncologist request sent.')) setSelected(null)
        }}>{active?.doctor_id === selected.id ? 'Current primary oncologist' : pending ? 'A primary request is pending' : 'Request as primary oncologist'}</Button>
      </div>
    </Dialog>}
  </>
}

export function RecordsList({ items, onRemove, resource = 'records' }: {
  items: MedicalRecord[]; onRemove?: (record: MedicalRecord) => void; resource?: 'records' | 'credential-documents'
}) {
  if (!items.length) return <Empty title="No documents yet" icon={<FileText size={22}/>}/>
  return <div className="simple-list">{items.map(item => <div key={item.id} className="simple-row record-row">
    <span className="icon-box blue"><FileText size={20}/></span><div className="row-main"><strong>{item.name}</strong><small>{dateLabel(item.created_at)} · {Math.max(1,Math.ceil(item.size / 1024))} KB</small></div>
    <a className="button secondary" href={'/api/' + resource + '/' + item.id} download={item.name} aria-label={'Download ' + item.name}><Download size={16}/><span>Download</span></a>
    {onRemove && <button className="icon-button danger-text" aria-label={'Delete ' + item.name} onClick={() => onRemove(item)}><Trash2 size={17}/></button>}
  </div>)}</div>
}
export function RecordsPage({ data, act }: { data: PatientWorkspace; act: Action }) {
  const [show, setShow] = useState(false)
  const [remove, setRemove] = useState<MedicalRecord | null>(null)
  const [problem, setProblem] = useState('')
  const [query, setQuery] = useState('')
  const items = data.records.filter(record => record.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <Header title="Medical records" description="Upload and manage fictional documents for your care team." action={<Button onClick={() => { setProblem(''); setShow(true) }}><Upload size={17}/> Upload document</Button>}/>
    <Panel title="Your documents" subtitle="PDF, JPEG, and PNG up to 8 MB each." action={<label className="input-with-icon"><Search size={17}/><input aria-label="Search documents" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search documents"/></label>}>
      <RecordsList items={items} onRemove={setRemove}/>
    </Panel>
    {show && <Dialog title="Upload a demo document" close={() => setShow(false)}><Form className="dialog-content" onSubmit={async data => {
      const file = data.get('file')
      if (!(file instanceof File) || !file.size) { setProblem('Choose a file to upload.'); return false }
      if (file.size > maxDocumentBytes || (file.type && !documentTypes.includes(file.type))) { setProblem('Choose a PDF, JPEG, or PNG up to 8 MB.'); return false }
      if (await act(() => upload(file), 'Document uploaded.')) { setShow(false); return true }
      return false
    }}>{busy => <>
      {problem && <ErrorLine text={problem}/>}<Field label="Fictional document" hint="PDF, JPEG, or PNG · 8 MB maximum"><input type="file" name="file" required accept=".pdf,.jpg,.jpeg,.png"/></Field>
      <Button type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload document'}</Button>
    </>}</Form></Dialog>}
    {remove && <Dialog title="Delete this document?" close={() => setRemove(null)}><div className="dialog-content">
      <p>{remove.name} will be removed from your chart.</p><div className="actions"><Button kind="secondary" onClick={() => setRemove(null)}>Keep document</Button>
        <Button kind="danger" onClick={async () => { if (await act(() => api('/records/' + remove.id,'DELETE'), 'Document deleted.')) setRemove(null) }}>Delete document</Button></div>
    </div></Dialog>}
  </>
}

export function TimelineViews({ data, act, initial = 'calendar' }: { data: Timeline; act?: Action; initial?: string }) {
  const tabs = { calendar: 'Treatment calendar', symptoms: 'Symptom diary', consultations: 'Consultation notes', prescriptions: 'Prescriptions', referrals: 'Referrals' }
  const [tab, setTab] = useState(Object.hasOwn(tabs, initial) ? initial : 'calendar')
  const [diary, setDiary] = useState(false)
  return <>
    <div className="tabs" aria-label="Care plan sections">{Object.entries(tabs).map(([id,label]) => <button key={id} aria-pressed={id === tab} className={id === tab ? 'selected' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>
    {tab === 'calendar' && <CalendarView title="Treatment calendar" entries={data.treatments.map(item => ({ id: item.id, date: item.occurs_on, title: item.title, detail: item.notes }))}/>}
    {tab === 'symptoms' && <Panel title="Symptom diary" subtitle="Entries are visible to clinicians with chart sharing." action={act && <Button onClick={() => setDiary(true)}><Plus size={17}/> Add entry</Button>}>
      {data.symptoms.length ? <div className="simple-list">{data.symptoms.map(item => <div className="simple-row" key={item.id}><span className="icon-box sand"><ClipboardPlus size={19}/></span><div className="row-main"><strong>{item.description}</strong><small>{dateLabel(item.occurred_on)}</small></div><Badge status="pending" label={item.severity + ' / 10'}/></div>)}</div> : <Empty title="No symptom entries yet"/>}
    </Panel>}
    {tab === 'consultations' && <Panel title="Consultation notes">
      {data.consultations.length ? <div className="care-entries">{data.consultations.map((item,index) => <article key={index}><small>{item.doctor} · {dateLabel(item.created_at)}</small>
        <p>{item.summary}</p>{item.follow_up && <p><strong>Follow-up</strong><br/>{item.follow_up}</p>}</article>)}</div> : <Empty title="No consultation notes yet"/>}
    </Panel>}
    {tab === 'prescriptions' && <Panel title="Prescriptions" subtitle={demoPrescribingLabel}>
      {data.prescriptions.length ? <div className="care-entries">{data.prescriptions.map((item,index) => <article key={index}><Badge status="pending" label="Fictional prescription"/><h3>{item.item}</h3>
        <small>{item.doctor} · {dateLabel(item.created_at)}</small><p>{item.instructions}</p><small>{demoPrescribingLabel}</small></article>)}</div> : <Empty title="No sample prescriptions yet"/>}
    </Panel>}
    {tab === 'referrals' && <Panel title="Specialist referrals" subtitle="You can manage record sharing separately in Profile & privacy.">
      {data.referrals.length ? <div className="care-entries">{data.referrals.map(item => <article key={item.id}>
        <div className="split-row"><h3>{item.target}</h3><Badge status={item.status}/></div><small>Referred by {item.doctor} · {dateLabel(item.created_at)}</small><p>{item.reason}</p>
        {act && item.status === 'pending' && <div className="actions">
          <Button onClick={() => void act(() => api('/referrals/' + item.id,'PATCH',{ action: 'accepted' }), 'Referral accepted. Manage chart sharing in Profile & privacy.')}>Accept referral</Button>
          <Button kind="secondary" onClick={() => void act(() => api('/referrals/' + item.id,'PATCH',{ action: 'declined' }), 'Referral declined.')}>Decline</Button>
        </div>}
        {act && item.status === 'accepted' && <Button kind="secondary" onClick={() => void act(() => api('/referrals/' + item.id,'PATCH',{ action: 'closed' }), 'Referral ended.')}>End referral</Button>}
      </article>)}</div> : <Empty title="No referrals yet"/>}
    </Panel>}
    {diary && act && <Dialog title="Add symptom diary entry" close={() => setDiary(false)}><Form className="dialog-content" onSubmit={async form => {
      const result = await act(() => api('/symptoms','POST',{ date: formText(form,'date'), severity: Number(form.get('severity')), description: formText(form,'description') }), 'Diary entry saved.')
      if (result) setDiary(false)
      return result
    }}>{busy => <>
      <div className="form-grid"><Field label="Date"><input type="date" name="date" defaultValue={today()} max={today()} required/></Field>
        <Field label="Severity (1–10)"><input name="severity" type="number" min={1} max={10} required/></Field></div>
      <Field label="What did you notice?"><textarea name="description" rows={4} maxLength={1500} required/></Field>
      <Button type="submit" disabled={busy}>Save entry</Button>
    </>}</Form></Dialog>}
  </>
}
export function CarePage({ data, act, section }: { data: PatientWorkspace; act: Action; section?: string }) {
  return <><Header title="Treatment plan" description="Review your follow-up dates, diary, notes, and specialist referrals."/><TimelineViews data={data} act={act} initial={section}/></>
}
