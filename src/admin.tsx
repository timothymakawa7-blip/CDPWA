import { useState } from 'react'
import { BadgeCheck, Download, Search, ShieldCheck } from './icons.tsx'
import type { Account, AdminWorkspace, Complaint, Credential } from '../shared/types.ts'
import { api } from './api.ts'
import { RecordsList } from './patient.tsx'
import type { Action } from './api.ts'
import { Avatar, Badge, Button, CheckLabel, Dialog, Empty, Field, Form, Header, Panel, Select, dateLabel, formText, titleCase } from './ui.tsx'

function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="input-with-icon"><Search size={17}/><input aria-label={label} value={value} placeholder={label} onChange={event => onChange(event.target.value)}/></label>
}
const contains = (query: string, ...values: (string | number | null | undefined)[]) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase())

export function CredentialsPage({ data, act }: { data: AdminWorkspace; act: Action }) {
  const [query, setQuery] = useState('')
  const [reviewId, setReviewId] = useState<number | null>(null)
  const selected = data.credentials.find(item => item.review_id === reviewId)
  const rows = data.credentials.filter(item => contains(query,item.name,item.email,item.specialty,item.status,item.hospital,item.registration))
  return <>
    <Header title="Credential reviews" description="Review fictional professional submissions for access to clinical tools."/>
    <div className="callout compact"><ShieldCheck size={20}/> This demo simulates Ministry of Health confirmation. An administrator checks the submitted documents and records a reference manually.</div>
    <Panel title="Professional submissions" action={<SearchBox value={query} onChange={setQuery} label="Search credential reviews"/>}>
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>Oncologist</th><th>Specialty</th><th>Registration ID</th><th>Review status</th><th>Action</th></tr></thead>
        <tbody>{rows.map(item => <tr key={item.id}><td><div className="identity"><Avatar name={item.name}/><div><strong>{item.name}</strong><small>{item.hospital}</small></div></div></td>
          <td>{item.specialty}</td><td>{item.registration}</td><td><Badge status={item.status} label={item.status === 'verified' ? 'Demo verified' : undefined}/>
            {item.status === 'pending' && !item.credential_documents.length && <small>Awaiting documents</small>}</td>
          <td><Button kind="secondary" onClick={() => setReviewId(item.review_id)}>Review</Button></td></tr>)}</tbody>
      </table></div> : <Empty title={query ? 'No credential reviews match your search' : 'No credential submissions'} icon={<BadgeCheck size={21}/>}/>}
    </Panel>
    {selected && <CredentialReview item={selected} act={act} close={() => setReviewId(null)}/>}
  </>
}

function CredentialReview({ item, act, close }: { item: Credential; act: Action; close: () => void }) {
  const [decision, setDecision] = useState('')
  const canApprove = item.status === 'pending' && item.credential_documents.length > 0
  return <Dialog title={'Review ' + item.name} close={close}><div className="dialog-content">
    <dl className="details">
      <div><dt>Registration ID</dt><dd>{item.registration}</dd></div>
      <div><dt>Specialty</dt><dd>{item.specialty}</dd></div>
      <div><dt>County</dt><dd>{item.county}</dd></div>
      <div><dt>Hospital</dt><dd>{item.hospital}</dd></div>
      <div><dt>Qualifications</dt><dd>{item.qualifications}</dd></div>
      <div><dt>Current status</dt><dd><Badge status={item.status}/></dd></div>
      {item.confirmation_reference && <div><dt>Demo reference</dt><dd>{item.confirmation_reference}</dd></div>}
      {item.note && <div><dt>Review note</dt><dd>{item.note}</dd></div>}
    </dl>
    {item.credential_documents.length
      ? <RecordsList resource="credential-documents" items={item.credential_documents}/>
      : <p>The oncologist must upload credentials before approval.</p>}
    <a className="text-button" href="https://registers.kmpdc.go.ke/localPractitioners/getLicensedMedicalPractitioners/" target="_blank" rel="noreferrer">KMPDC practitioner register</a>
    <Form onSubmit={async form => {
      const body = { ...Object.fromEntries(form), reviewId: item.review_id, confirmed: form.has('confirmed') }
      const result = await act(() => api('/admin/credentials/' + item.id, 'PATCH', body), 'Credential review saved.')
      if (result) close()
      return result
    }}>{busy => <>
      <Field label="Review decision"><Select name="status" required value={decision} onChange={event => setDecision(event.target.value)}>
        <option value="" disabled>Choose a decision</option>
        {canApprove && <option value="verified">Approve for demo</option>}
        {item.status !== 'rejected' && <option value="rejected">{item.status === 'suspended' ? 'Lift suspension and request new credentials' : 'Reject and request new credentials'}</option>}
        {item.status !== 'suspended' && <option value="suspended">Suspend clinical access</option>}
      </Select></Field>
      {decision === 'verified' && <>
        <Field label="Ministry of Health confirmation reference" hint="Use a fictional reference for this manual simulation.">
          <input name="confirmationReference" required maxLength={160} pattern={'.*\\S.*'}/>
        </Field>
        <label className="check-label"><input type="checkbox" name="confirmed" required/>
          <span>I checked the uploaded credentials against the simulated Ministry of Health confirmation.</span>
        </label>
      </>}
      <Field label="Note to clinician (optional)"><textarea name="note" maxLength={600} rows={3}/></Field>
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save review'}</Button>
    </>}</Form>
  </div></Dialog>
}

export function AccountsPage({ data, act }: { data: AdminWorkspace; act: Action }) {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [target, setTarget] = useState<Account | null>(null)
  const rows = data.accounts.filter(item => (!role || role === item.role) && contains(query,item.name,item.email,item.active ? 'enabled' : 'disabled'))
  return <>
    <Header title="User accounts" description="Search and manage access for patient and clinician accounts."/>
    <Panel title="Directory of accounts" action={<div className="actions"><SearchBox value={query} onChange={setQuery} label="Search accounts"/>
      <Select aria-label="Filter by role" value={role} onChange={event => setRole(event.target.value)}><option value="">All roles</option><option value="patient">Patient</option><option value="doctor">Oncologist</option><option value="admin">Administrator</option></Select></div>}>
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>Account</th><th>Role</th><th>Access</th><th>Created</th><th>Action</th></tr></thead>
        <tbody>{rows.map(item => <tr key={item.id}><td><div className="identity"><Avatar name={item.name}/><div><strong>{item.name}</strong><small>{item.email}{item.demo ? ' · Seeded demo' : ''}</small></div></div></td>
          <td>{item.role === 'doctor' ? 'Oncologist' : item.role === 'admin' ? 'Administrator' : 'Patient'}</td><td><Badge status={item.active ? 'active' : 'suspended'} label={item.active ? 'Enabled' : 'Disabled'}/></td><td>{dateLabel(item.created_at)}</td>
          <td>{item.role !== 'admin' ? <Button kind="secondary" onClick={() => setTarget(item)}>{item.active ? 'Disable' : 'Enable'}</Button> : 'Managed locally'}</td></tr>)}</tbody>
      </table></div> : <Empty title="No accounts match your search"/>}
    </Panel>
    {target && <Dialog title={(target.active ? 'Disable ' : 'Enable ') + target.name + '?'} close={() => setTarget(null)}>
      <div className="dialog-content"><p>{target.active ? 'This ends current sessions and prevents the account from signing in.' : 'This restores sign-in for the account.'}</p>
        <Button kind={target.active ? 'danger' : 'primary'} onClick={async () => {
          if (await act(() => api('/admin/accounts/' + target.id,'PATCH',{ active: !target.active }), target.active ? 'Account disabled.' : 'Account enabled.')) setTarget(null)
        }}>{target.active ? 'Disable account' : 'Enable account'}</Button></div>
    </Dialog>}
  </>
}
export function AuditPage({ data }: { data: AdminWorkspace }) {
  const [query, setQuery] = useState('')
  const rows = data.audit.filter(item => contains(query,item.actor,item.action,item.entity,item.entity_id))
  function download() {
    const cell = (value: unknown) => {
      const text = String(value ?? '')
      return '"' + (/^\s*[=+\-@\t\r\n]/.test(text) ? "'" + text : text).replaceAll('"','""') + '"'
    }
    const body = [['Time (UTC)','Actor','Action','Record','Record ID'], ...rows.map(row => [row.created_at,row.actor ?? 'System',row.action,row.entity,row.entity_id])].map(row => row.map(cell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'tiba-demo-audit.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <>
    <Header title="Audit log" description="Review the latest 200 recorded system events." action={<Button kind="secondary" disabled={!rows.length} onClick={download}><Download size={17}/> Export shown events</Button>}/>
    <Panel title="System events" action={<SearchBox value={query} onChange={setQuery} label="Search audit events"/>}>
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>Time (EAT)</th><th>Actor</th><th>Action</th><th>Record</th></tr></thead>
        <tbody>{rows.map(item => <tr key={item.id}><td>{dateLabel(item.created_at,{ day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
          <td>{item.actor ?? 'System'}</td><td>{item.action.replaceAll('.',' · ').replaceAll('_',' ')}</td><td>{titleCase(item.entity)}{item.entity_id !== null ? ' #' + item.entity_id : ''}</td></tr>)}</tbody>
      </table></div> : <Empty title="No matching audit events"/>}
    </Panel>
  </>
}
export function ComplaintsPage({ data, act }: { data: AdminWorkspace; act: Action }) {
  const [query, setQuery] = useState('')
  const [item, setItem] = useState<Complaint | null>(null)
  const rows = data.complaints.filter(item => contains(query,item.name,item.category,item.status,item.summary))
  return <>
    <Header title="Support cases" description="Track operational complaints and reply in the portal."/>
    <Panel title="Submitted cases" action={<SearchBox value={query} onChange={setQuery} label="Search support cases"/>}>
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>Submitted by</th><th>Category</th><th>Summary</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td>{row.name}</td><td>{row.category}</td><td className="clipped-cell">{row.summary}</td><td><Badge status={row.status}/></td>
          <td><Button kind="secondary" onClick={() => setItem(row)}>Open case</Button></td></tr>)}</tbody>
      </table></div> : <Empty title="No matching support cases"/>}
    </Panel>
    {item && <Dialog title={item.category + ' support case'} close={() => setItem(null)}>
      <div className="dialog-content"><p><strong>{item.name}</strong> · {dateLabel(item.created_at)}</p><p>{item.summary}</p>
        <Form onSubmit={async form => {
          const result = await act(() => api('/admin/complaints/' + item.id,'PATCH',Object.fromEntries(form)), 'Support case updated.')
          if (result) setItem(null)
          return result
        }}>{busy => <>
          <Field label="Status"><Select name="status" defaultValue={item.status}><option value="open">Open</option><option value="in_review">In review</option><option value="resolved">Resolved</option></Select></Field>
          <Field label="Response to user"><textarea name="response" defaultValue={item.response} maxLength={1000} rows={4}/></Field>
          <Button type="submit" disabled={busy}>Save support case</Button>
        </>}</Form>
      </div>
    </Dialog>}
  </>
}
export function AdminSettings({ data, act }: { data: AdminWorkspace; act: Action }) {
  return <>
    <Header title="Demo settings" description="Configure registration and the notice shown in each portal."/>
    <Panel title="Local configuration">
      <Form className="panel-body form-limit" onSubmit={form => act(() => api('/admin/settings','PATCH',{ demoLabel: formText(form,'demoLabel'), registrationOpen: form.has('registrationOpen') }), 'Demo settings saved.')}>{busy => <>
        <Field label="Demo notice" hint="A demo environment label is always shown in the portal."><input required name="demoLabel" defaultValue={data.settings.demoLabel} maxLength={70}/></Field>
        <CheckLabel name="registrationOpen" defaultChecked={data.settings.registrationOpen}>Allow new patient and oncologist registration</CheckLabel>
        <div><Button type="submit" disabled={busy}>Save settings</Button></div>
      </>}</Form>
    </Panel>
  </>
}
