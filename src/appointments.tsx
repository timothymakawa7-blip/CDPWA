import { useState } from 'react'
import { CalendarDays, CalendarPlus, Clock4, MapPin, Search, Video } from './icons.tsx'
import type { Appointment, DoctorWorkspace, Method, Slot, User, Workspace } from '../shared/types.ts'
import { methodLabels } from '../shared/catalog.ts'
import { api, useResource } from './api.ts'
import type { Action } from './api.ts'
import { CalendarView, calendarDate } from './calendar.tsx'
import { upcoming } from './overview.tsx'
import { Badge, Button, Dialog, Empty, ErrorLine, Field, Form, Header, Loading, Panel, Select, dateLabel, formText, slotLabel, timeLabel, today } from './ui.tsx'

type Modal = { kind: 'book' } | { kind: 'reschedule' | 'room' | 'cancel'; item: Appointment } | { kind: 'availability' }
type BookingAction = 'confirm' | 'decline' | 'cancel' | 'complete'

function BookingForm({ item, doctors, act, revision, close }: {
  item?: Appointment; doctors: { id: number; name: string }[]; act: Action; revision: number; close: () => void;
}) {
  const [doctor, setDoctor] = useState(item?.doctor_id ?? doctors[0]?.id ?? 0)
  const [method, setMethod] = useState<Method | ''>('')
  const slots = useResource<Slot[]>(doctor ? '/availability/' + doctor : null, revision)
  const available = (slots.value ?? []).filter(slot => slot.id !== item?.slot_id && (!method || slot.method === method))
  return <Form className="dialog-content" onSubmit={async form => {
    const slotId = Number(form.get('slotId'))
    const result = await act(() => item
      ? api('/appointments/' + item.id, 'PATCH', { action: 'reschedule', slotId })
      : api('/appointments', 'POST', { doctorId: doctor, slotId, reason: formText(form,'reason') }),
    item ? 'Replacement time proposed.' : 'Appointment request sent.')
    if (result) close()
    return result
  }}>{busy => <>
    {!item && <Field label="Care team member"><Select name="doctorId" value={doctor} onChange={event => setDoctor(Number(event.target.value))}>
      {doctors.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
    </Select></Field>}
    {item && <p className="muted">The current time is released when you propose a replacement. The other participant can confirm or decline your proposal.</p>}
    <Field label="Visit type"><Select value={method} onChange={event => setMethod(event.target.value as Method | '')}>
      <option value="">All visit types</option><option value="online">Online consultation</option><option value="physical">Hospital visit</option>
    </Select></Field>
    {slots.error ? <ErrorLine text={slots.error}/> : !slots.value ? <Loading/> : !available.length ? <p>No open times match this visit type.</p> : (
      <Field label="Available times (EAT)"><Select name="slotId" key={doctor + ':' + method} required defaultValue="">
        <option value="" disabled>Choose a time</option>{available.map(slot => <option value={slot.id} key={slot.id}>{slotLabel(slot.starts_at)} · {methodLabels[slot.method]}</option>)}
      </Select></Field>
    )}
    {!item && <Field label="Scheduling note (optional)" hint="Keep clinical details in your chart."><textarea name="reason" maxLength={300} rows={2}/></Field>}
    <Button type="submit" disabled={busy || !available.length}>{item ? 'Propose new time' : 'Request appointment'}</Button>
  </>}</Form>
}

function ConsultationRoom({ id }: { id: number }) {
  const room = useResource<{ startsAt: number }>('/appointments/' + id + '/room')
  if (room.error) return <div className="dialog-content"><ErrorLine text={room.error}/></div>
  if (!room.value) return <Loading/>
  return <div className="dialog-content"><div className="consultation-room"><Video size={36}/><strong>Simulated consultation room</strong>
    <span>{slotLabel(room.value.startsAt)}</span></div><p>This demonstration shows the consultation entry point. Camera, microphone, and live video are disabled.</p></div>
}

export function AppointmentsPage({ user, data, act, revision }: { user: User; data: Workspace; act: Action; revision: number }) {
  const [tab, setTab] = useState('upcoming')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState<Modal | null>(null)
  const close = () => setModal(null)
  const doctorData = data.role === 'doctor' ? data : null
  const clinical = !doctorData || doctorData.profile.status === 'verified'
  const future = upcoming(data.appointments)
  const isAdmin = data.role === 'admin'
  const contacts = data.role === 'patient' ? data.contacts : []
  const list = (tab === 'upcoming' ? future : tab === 'history' ? data.appointments.filter(item => !future.includes(item)) : data.appointments)
    .filter(item => [item.patient,item.doctor,item.hospital,item.status,methodLabels[item.method]].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const update = (item: Appointment, action: BookingAction) => act(() => api((isAdmin ? '/admin' : '') + '/appointments/' + item.id, 'PATCH', { action }),
    { confirm: 'Appointment confirmed.', decline: 'Appointment declined.', cancel: 'Appointment cancelled.', complete: 'Appointment completed.' }[action])
  return <>
    <Header title="Appointments" description={isAdmin ? 'Review scheduling activity across the demonstration.' : 'Manage your consultations and hospital visits. Times shown in EAT.'}
      action={data.role === 'patient' && contacts.length > 0 && <Button onClick={() => setModal({ kind: 'book' })}><CalendarPlus size={18}/> Request appointment</Button>}/>
    {data.role === 'patient' && !contacts.length && <div className="callout"><strong>Appointment requests become available when an oncologist joins your care team.</strong></div>}
    <div className="tabs" aria-label="Appointment views">{(isAdmin ? ['upcoming','history','all'] : doctorData ? ['upcoming','calendar','history','availability'] : ['upcoming','calendar','history']).map(view =>
      <button className={view === tab ? 'selected' : ''} aria-pressed={view === tab} key={view} onClick={() => setTab(view)}>{view[0].toUpperCase() + view.slice(1)}</button>)}</div>
    {tab === 'availability' && doctorData ? <Availability data={doctorData} act={act} create={() => setModal({ kind: 'availability' })}/> : tab === 'calendar' ?
      <CalendarView title="Appointment calendar" entries={data.appointments.map(item => ({ id: item.id, date: calendarDate(item.starts_at),
        title: data.role === 'doctor' ? item.patient : item.doctor, detail: timeLabel(item.starts_at) + ' EAT · ' + methodLabels[item.method] + ' · ' + item.status }))}/> :
      <Panel title={tab === 'upcoming' ? 'Upcoming appointments' : tab === 'history' ? 'Appointment history' : 'All appointments'}
        action={<label className="input-with-icon"><Search size={17}/><input aria-label="Search appointments" placeholder="Search appointments" value={query} onChange={event => setQuery(event.target.value)}/></label>}>
        {list.length ? <div className="simple-list">{list.map(item => {
          const open = ['pending','confirmed'].includes(item.status)
          const future = item.starts_at > Date.now()
          const otherProposed = item.proposed_by !== user.id
          return <article className="simple-row appointment-row" key={item.id}>
            <div className="date-box"><small>{dateLabel(item.starts_at,{ month: 'short' })}</small><strong>{dateLabel(item.starts_at,{ day: 'numeric' })}</strong></div>
            <div className="row-main"><strong>{isAdmin ? item.patient + ' · ' + item.doctor : data.role === 'doctor' ? item.patient : item.doctor}</strong>
              <small>{methodLabels[item.method]} · {timeLabel(item.starts_at)}–{timeLabel(item.ends_at)} EAT</small>
              <small>{item.method === 'physical' && <><MapPin size={13}/> {item.hospital}</>}{item.reason && <span>{item.reason}</span>}</small>
            </div>
            <Badge status={item.status}/>
            {open && <div className="actions appointment-actions">
              {!isAdmin && clinical && future && item.status === 'pending' && otherProposed && <>
                <Button onClick={() => void update(item,'confirm')}>Confirm</Button><Button kind="quiet" onClick={() => void update(item,'decline')}>Decline</Button></>}
              {!isAdmin && clinical && future && <Button kind="secondary" onClick={() => setModal({ kind: 'reschedule', item })}>Reschedule</Button>}
              {!isAdmin && clinical && item.status === 'confirmed' && item.method === 'online' && item.ends_at > Date.now() &&
                <Button kind="secondary" onClick={() => setModal({ kind: 'room', item })}><Video size={16}/> Demo room</Button>}
              {doctorData && clinical && item.status === 'confirmed' && !future && <Button onClick={() => void update(item,'complete')}>Mark complete</Button>}
              <Button kind="quiet" onClick={() => setModal({ kind: 'cancel', item })}>Cancel</Button>
            </div>}
          </article>
        })}</div> : <Empty title={query ? 'No appointments match your search' : 'No appointments to display'} icon={<CalendarDays size={22}/>}/>}
      </Panel>}
    {modal?.kind === 'book' && <Dialog title="Request an appointment" close={close}><BookingForm doctors={contacts} act={act} revision={revision} close={close}/></Dialog>}
    {modal?.kind === 'reschedule' && <Dialog title="Propose a new time" close={close}><BookingForm item={modal.item} doctors={contacts} act={act} revision={revision} close={close}/></Dialog>}
    {modal?.kind === 'room' && <Dialog title="Online consultation" close={close}><ConsultationRoom id={modal.item.id}/></Dialog>}
    {modal?.kind === 'cancel' && <Dialog title="Cancel appointment?" close={close}><div className="dialog-content"><p>{slotLabel(modal.item.starts_at)} · {methodLabels[modal.item.method]}</p>
      <div className="actions"><Button kind="secondary" onClick={close}>Keep appointment</Button><Button kind="danger" onClick={async () => { if (await update(modal.item,'cancel')) close() }}>Cancel appointment</Button></div></div></Dialog>}
    {modal?.kind === 'availability' && doctorData && <Dialog title="Add availability" close={close}>
      <Form className="dialog-content" onSubmit={async form => {
        const startsAt = Date.parse(formText(form,'date') + 'T' + formText(form,'time') + ':00+03:00')
        const result = await act(() => api('/availability','POST',{ startsAt, minutes: Number(form.get('minutes')), method: formText(form,'method') }), 'Availability added.')
        if (result) close()
        return result
      }}>{busy => <>
        <div className="form-grid"><Field label="Date in Kenya"><input name="date" type="date" min={today()} required/></Field><Field label="Time (EAT)"><input name="time" type="time" required/></Field></div>
        <div className="form-grid"><Field label="Duration in minutes"><input name="minutes" type="number" min={15} max={180} defaultValue={30} required/></Field>
          <Field label="Method"><Select name="method">{(doctorData.profile.method === 'both' ? ['online','physical'] as const : [doctorData.profile.method]).map(mode => <option key={mode} value={mode}>{methodLabels[mode]}</option>)}</Select></Field></div>
        <Button type="submit" disabled={busy}>Add time slot</Button>
      </>}</Form></Dialog>}
  </>
}
function Availability({ data, act, create }: { data: DoctorWorkspace; act: Action; create: () => void }) {
  return <Panel title="Availability" subtitle="Bookable time slots for your care team." action={data.profile.status === 'verified' && <Button onClick={create}><CalendarPlus size={17}/> Add time slot</Button>}>
    {data.profile.status !== 'verified' ? <Empty title="Availability requires demo verification"/> : data.slots.length ?
      <div className="simple-list">{data.slots.map(slot => <div className="simple-row" key={slot.id}><span className="icon-box green"><Clock4 size={20}/></span>
        <div className="row-main"><strong>{slotLabel(slot.starts_at)}</strong><small>{methodLabels[slot.method]} · {Math.round((slot.ends_at - slot.starts_at) / 60_000)} minutes</small></div>
        <Badge status={slot.booked ? 'confirmed' : 'active'} label={slot.booked ? 'Booked' : 'Open'}/>
        {!slot.booked && <Button kind="quiet" onClick={() => void act(() => api('/availability/' + slot.id, 'DELETE'), 'Time slot removed.')}>Remove</Button>}
      </div>)}</div> : <Empty title="No availability added"/>}
  </Panel>
}
