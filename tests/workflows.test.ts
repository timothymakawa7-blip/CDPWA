import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import type { AddressInfo } from 'node:net'
import { createApp } from '../server/app.ts'
import { Database } from '../server/database.ts'
import { samplePdf, seedDemo } from '../server/seed.ts'
import { demoAccounts } from '../shared/demo.ts'
import { maxDocumentBytes } from '../shared/catalog.ts'
import type { AdminWorkspace, ClinicalChart, Doctor, DoctorWorkspace, PatientWorkspace, Slot } from '../shared/types.ts'

const secondaryDemoPassword = 'TibaDemo!2026'
const patientIdentity = { role: 'patient', name: 'Kendi Biko Demo', email: 'kendi@tiba.example', password: 'UniqueDemo!900',
  privacy: true, county: 'Kisumu', sex: 'Female', cancerType: 'Not sure', background: 'Fictional demo background.', communications: 'in_app' }
const doctorIdentity = { role: 'doctor', name: 'Dr Test Fiction', email: 'registered@tiba.example',
  password: 'UniqueDemo!900', privacy: true, county: 'Nakuru', specialty: 'Medical oncology', hospital: 'Fictional Demo Hospital',
  registration: 'FIC-8188', qualifications: 'Sample qualification', method: 'both' }

async function fixture(t: TestContext, path = ':memory:') {
  const db = new Database(path)
  await seedDemo(db)
  const server = createApp(db).listen(0,'127.0.0.1')
  await new Promise<void>((resolve, reject) => server.once('listening', resolve).once('error', reject))
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  t.after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    db.close()
  })
  function client() {
    let cookie = ''
    async function request(path: string, method = 'GET', body?: unknown, headers: Record<string,string> = {}) {
      const multipart = body instanceof FormData
      const raw = Buffer.isBuffer(body)
      const response = await fetch(origin + '/api' + path, { method,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined || raw || multipart ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: multipart ? body : body === undefined ? undefined : raw ? new Uint8Array(body) : JSON.stringify(body),
      })
      const incoming = response.headers.get('set-cookie')
      if (incoming) cookie = incoming.split(';',1)[0]
      return response
    }
    async function expect(path: string, method: string, status: number, body?: unknown, headers?: Record<string,string>) {
      const response = await request(path,method,body,headers)
      if (response.status !== status) assert.fail(path + ' expected ' + status + ', got ' + response.status + ': ' + await response.text())
      return response
    }
    async function json<T>(path: string, method = 'GET', status = 200, body?: unknown): Promise<T> {
      return await (await expect(path,method,status,body)).json() as T
    }
    const login = (account: { email: string; password: string }) => expect('/auth/login','POST',200,account)
    return { request, expect, login, json }
  }
  return { db, client, origin }
}

async function mainAccounts(f: Awaited<ReturnType<typeof fixture>>) {
  const admin = f.client(), patient = f.client(), doctor = f.client()
  await Promise.all([admin.login(demoAccounts.admin),patient.login(demoAccounts.patient),doctor.login(demoAccounts.doctor)])
  return { admin, patient, doctor }
}

test('registration validates consent, hashes passwords, and supports authenticated login and logout', async t => {
  const { client, db } = await fixture(t)
  const unknown = client()
  await unknown.expect('/workspace','GET',401)
  const patient = client()
  await patient.expect('/auth/register','POST',400, { ...patientIdentity, privacy: false })
  const registered = await patient.expect('/auth/register','POST',201,patientIdentity)
  assert.match(registered.headers.get('set-cookie') ?? '', /HttpOnly; SameSite=Strict/i)
  const profile = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(profile.profile.county,'Kisumu')
  const secret = db.get<{ password_hash: string }>('SELECT password_hash FROM users WHERE email = ?',patientIdentity.email)
  assert.match(secret?.password_hash ?? '', /^[a-f0-9]{32}:[a-f0-9]{128}$/)
  assert.notEqual(secret?.password_hash,patientIdentity.password)
  await unknown.expect('/auth/register','POST',409,patientIdentity)
  await patient.expect('/auth/logout','POST',204)
  await patient.expect('/workspace','GET',401)
  await patient.expect('/auth/login','POST',401,{ ...patientIdentity,password: 'incorrect' })
  await patient.login(patientIdentity)
  await patient.expect('/workspace','GET',200)
})

function profileWithFiles(profile: object, files: File[]) {
  const form = new FormData()
  form.set('profile', JSON.stringify(profile))
  for (const file of files) form.append('documents', file)
  return form
}

test('patients select a sex and can enter and later replace an unlisted cancer type', async t => {
  const { client } = await fixture(t)
  const patient = client()
  const other = { ...patientIdentity, cancerType: 'Other' }
  for (const invalid of [
    { ...patientIdentity, sex: undefined }, { ...patientIdentity, sex: 'invalid' },
    { ...patientIdentity, cancerType: undefined }, other,
    { ...other, customCancerType: '   ' }, { ...other, customCancerType: 'x'.repeat(121) },
  ]) {
    await patient.expect('/auth/register', 'POST', 400, invalid)
  }
  await patient.expect('/auth/register', 'POST', 201, { ...other, customCancerType: '  Thyroid  ' })
  const { profile } = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(profile.sex, 'Female')
  assert.equal(profile.cancer_type, 'Thyroid')

  await patient.expect('/profile', 'PATCH', 400, other)
  await patient.expect('/profile', 'PATCH', 204, { ...patientIdentity, sex: 'Prefer not to say', cancerType: 'Lung' })
  const updated = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(updated.profile.sex, 'Prefer not to say')
  assert.equal(updated.profile.cancer_type, 'Lung')
})

test('patient registration saves notes and multiple attachments in the private chart', async t => {
  const { client } = await fixture(t)
  const patient = client()
  const pdf = new File([new Uint8Array(samplePdf())], 'report.pdf', { type: 'application/pdf' })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kvxkAAAAASUVORK5CYII=', 'base64')
  const photo = new File([png], 'photo.png', { type: 'image/png' })
  const files = [pdf, photo]
  const profile = { ...patientIdentity, cancerType: 'Other', customCancerType: 'Thyroid' }
  await patient.expect('/auth/register', 'POST', 201, profileWithFiles(profile, files))

  const chart = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(chart.profile.background, patientIdentity.background)
  assert.equal(chart.profile.sex, patientIdentity.sex)
  assert.equal(chart.profile.cancer_type, 'Thyroid')
  assert.equal(chart.records.length, files.length)
  const otherPatient = client()
  await otherPatient.login(demoAccounts.patient)
  for (const file of files) {
    const record = chart.records.find(item => item.name === file.name)
    assert.ok(record)
    assert.equal(record.mime, file.type)
    const downloaded = await patient.expect('/records/' + record.id, 'GET', 200)
    assert.deepEqual(await downloaded.arrayBuffer(), await file.arrayBuffer())
    await otherPatient.expect('/records/' + record.id, 'GET', 403)
  }
})

test('failed attachment validation allows retry for a patient without notes', async t => {
  const { client, db } = await fixture(t)
  const patient = client()
  const noNotes = { ...patientIdentity, background: '' }
  const good = new File([new Uint8Array(samplePdf())], 'report.pdf', { type: 'application/pdf' })
  const bad = new File(['incomplete'], 'damaged.pdf', { type: 'application/pdf' })
  await patient.expect('/auth/register', 'POST', 415, profileWithFiles(noNotes, [good, bad]))
  assert.equal(db.get('SELECT id FROM users WHERE email = ?', noNotes.email), undefined)
  await patient.expect('/auth/register', 'POST', 201, profileWithFiles(noNotes, [good]))
  const chart = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(chart.profile.background, '')
  assert.equal(chart.records.length, 1)
})

test('registration enforces individual and combined document size limits before creating an account', async t => {
  const { client, db } = await fixture(t)
  const patient = client()
  function paddedPdf(name: string, size: number) {
    const sample = samplePdf()
    const end = sample.lastIndexOf('%%EOF')
    const padding = new Uint8Array(size - sample.length).fill(32)
    return new File([new Uint8Array(sample.subarray(0, end)), padding, new Uint8Array(sample.subarray(end))],
      name, { type: 'application/pdf' })
  }
  const tooLarge = paddedPdf('large.pdf', maxDocumentBytes + 1)
  await patient.expect('/auth/register', 'POST', 413, profileWithFiles(patientIdentity, [tooLarge]))
  const files = [paddedPdf('first.pdf', maxDocumentBytes), paddedPdf('second.pdf', maxDocumentBytes),
    new File([new Uint8Array(samplePdf())], 'third.pdf', { type: 'application/pdf' })]
  await patient.expect('/auth/register', 'POST', 413, profileWithFiles(patientIdentity, files))
  assert.equal(db.get('SELECT id FROM users WHERE email = ?', patientIdentity.email), undefined)
})

test('only the requested verified clinician can accept; a new primary still needs permission', async t => {
  const f = await fixture(t)
  const { doctor, admin } = await mainAccounts(f)
  const newcomer = f.client(), other = f.client()
  await newcomer.expect('/auth/register','POST',201,patientIdentity)
  await other.login({ email: 'nyambura@tiba.example', password: secondaryDemoPassword })
  const directory = await newcomer.json<Doctor[]>('/directory')
  const main = directory.find(item => item.name === 'Dr. Amani Ndule')!
  const alternate = directory.find(item => item.name.includes('Nyambura'))!
  const assignment = await newcomer.json<{ id: number }>('/assignments','POST',201,{ doctorId: main.id })
  await newcomer.expect('/assignments','POST',409,{ doctorId: alternate.id })
  await other.expect('/assignments/' + assignment.id,'PATCH',403,{ action: 'accept' })
  const patientId = (await newcomer.json<PatientWorkspace & { viewer: number }>('/workspace')).viewer
  await doctor.expect('/patients/' + patientId + '/chart','GET',403)
  await doctor.expect('/assignments/' + assignment.id,'PATCH',204,{ action: 'accept' })
  await doctor.expect('/patients/' + patientId + '/chart','GET',403)
  await newcomer.expect('/consent/' + main.id,'PUT',204,{ granted: true })
  await newcomer.expect('/profile', 'PATCH', 204, { ...patientIdentity, cancerType: 'Other', customCancerType: 'Sarcoma' })
  const chart = await doctor.json<ClinicalChart>('/patients/' + patientId + '/chart')
  assert.equal(chart.profile.county, 'Kisumu')
  assert.equal(chart.profile.sex, patientIdentity.sex)
  assert.equal(chart.profile.cancer_type, 'Sarcoma')
  await admin.expect('/patients/' + patientId + '/chart','GET',403)
  assert.equal((await newcomer.json<PatientWorkspace>('/workspace')).assignments[0].status,'active')
})

test('oncologists must submit valid evidence that only they and administrators can download', async t => {
  const f = await fixture(t)
  const { patient, doctor, admin } = await mainAccounts(f)
  const applicant = f.client()
  const pdf = new File([new Uint8Array(samplePdf())], 'qualification.pdf', { type: 'application/pdf' })
  const bad = new File(['damaged'], 'licence.jpg', { type: 'image/jpeg' })
  await applicant.expect('/auth/register', 'POST', 400, doctorIdentity)
  await applicant.expect('/auth/register', 'POST', 400, profileWithFiles(doctorIdentity, []))
  await applicant.expect('/auth/register', 'POST', 415, profileWithFiles(doctorIdentity, [pdf, bad]))
  assert.equal(f.db.get('SELECT id FROM users WHERE email = ?', doctorIdentity.email), undefined)
  await applicant.expect('/auth/register', 'POST', 201, profileWithFiles(doctorIdentity, [pdf]))
  const { profile } = await applicant.json<DoctorWorkspace>('/workspace')
  assert.equal(profile.status, 'pending')
  assert.equal(profile.confirmation_reference, null)
  assert.equal(profile.credential_documents.length, 1)
  const [document] = profile.credential_documents
  assert.equal(document.name, pdf.name)
  const { credentials } = await admin.json<AdminWorkspace>('/workspace')
  const review = credentials.find(item => item.email === doctorIdentity.email)!
  assert.equal(review.review_id, profile.review_id)
  assert.deepEqual(review.credential_documents, profile.credential_documents)
  const path = '/credential-documents/' + document.id
  for (const user of [applicant, admin]) {
    const downloaded = await user.expect(path, 'GET', 200)
    assert.equal(downloaded.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await downloaded.arrayBuffer(), await pdf.arrayBuffer())
  }
  await f.client().expect(path, 'GET', 401)
  await patient.expect(path, 'GET', 403)
  await doctor.expect(path, 'GET', 403)
})

test('a legacy pending review without supporting files cannot be approved', async t => {
  const { client, db } = await fixture(t)
  const admin = client()
  await admin.login(demoAccounts.admin)
  const { credentials } = await admin.json<AdminWorkspace>('/workspace')
  const doctor = credentials.find(item => item.email === demoAccounts.pending.email)!
  const { id } = db.run("INSERT INTO credential_reviews (doctor_id,status) VALUES (?,'pending')", doctor.id)
  await admin.expect('/admin/credentials/' + doctor.id, 'PATCH', 400, {
    status: 'verified', reviewId: id, confirmed: true, confirmationReference: 'DEMO-123',
  })
})

test('credential review restricts discovery, appointments and clinical actions and suspension ends sessions', async t => {
  const f = await fixture(t)
  const { patient, admin } = await mainAccounts(f)
  const candidate = f.client()
  await candidate.login(demoAccounts.pending)
  const assets = await admin.json<AdminWorkspace>('/workspace')
  const doctor = assets.credentials.find(item => item.email === demoAccounts.pending.email)!
  const future = Date.now() + 20 * 86_400_000
  const availability = { startsAt: future, method: 'online', minutes: 30 }
  assert.equal((await patient.json<Doctor[]>('/directory')).some(item => item.id === doctor.id),false)
  await candidate.expect('/availability','POST',403,availability)
  await patient.expect('/assignments','POST',403,{ doctorId: doctor.id })
  const path = '/admin/credentials/' + doctor.id
  const approval = { status: 'verified', reviewId: doctor.review_id, confirmed: true, confirmationReference: 'DEMO-123' }
  await candidate.expect(path, 'PATCH', 403, approval)
  await admin.expect(path, 'PATCH', 400, { ...approval, reviewId: undefined })
  await admin.expect(path, 'PATCH', 400, { ...approval, confirmed: false })
  await admin.expect(path, 'PATCH', 400, { ...approval, confirmationReference: '  ' })
  await admin.expect(path, 'PATCH', 204, approval)
  const { profile } = await candidate.json<DoctorWorkspace>('/workspace')
  assert.equal(profile.confirmation_reference, approval.confirmationReference)
  assert.deepEqual(profile.credential_documents, doctor.credential_documents)
  assert.ok((await patient.json<Doctor[]>('/directory')).some(item => item.id === doctor.id))
  await candidate.expect('/availability','POST',201,availability)
  await admin.expect(path, 'PATCH', 204, { status: 'suspended', reviewId: profile.review_id })
  await candidate.expect('/workspace','GET',401)
  await candidate.login(demoAccounts.pending)
  const workspace = await candidate.json<DoctorWorkspace>('/workspace')
  assert.equal(workspace.profile.status,'suspended')
  await candidate.expect('/availability','POST',403,{ ...availability, startsAt: future + 60 * 60_000 })
  const proof = new File([new Uint8Array(samplePdf())], 'replacement.pdf', { type: 'application/pdf' })
  await candidate.expect('/profile', 'PATCH', 403, profileWithFiles({ ...workspace.profile, name: doctor.name }, [proof]))
})

test('credential edits require fresh proof and review before patient access resumes', async t => {
  const f = await fixture(t)
  const { patient, doctor, admin } = await mainAccounts(f)
  const { viewer } = await patient.json<PatientWorkspace & { viewer: number }>('/workspace')
  const chart = '/patients/' + viewer + '/chart'
  const original = await doctor.json<DoctorWorkspace & { viewer: number }>('/workspace')
  const path = '/admin/credentials/' + original.viewer
  const profile = { ...original.profile, name: 'Dr. Amani Ndule', bio: 'Updated biography.' }
  await doctor.expect('/profile', 'PATCH', 204, profile)
  await doctor.expect(chart, 'GET', 200)
  const changed = { ...profile, registration: 'FIC-UPDATE', reviewId: original.profile.review_id }
  await doctor.expect('/profile', 'PATCH', 400, changed)
  assert.equal((await doctor.json<DoctorWorkspace>('/workspace')).profile.registration, profile.registration)
  const proof = new File([new Uint8Array(samplePdf())], 'renewal.pdf', { type: 'application/pdf' })
  await doctor.expect('/profile', 'PATCH', 204, profileWithFiles(changed, [proof]))
  const pending = await doctor.json<DoctorWorkspace>('/workspace')
  assert.equal(pending.profile.status, 'pending')
  assert.equal(pending.profile.registration, changed.registration)
  assert.equal(pending.profile.confirmation_reference, null)
  assert.deepEqual(pending.profile.credential_documents.map(item => item.name), [proof.name])
  assert.deepEqual(pending.assignments, [])
  assert.deepEqual(pending.appointments, [])
  await doctor.expect(chart, 'GET', 403)
  await doctor.expect('/profile', 'PATCH', 409, profileWithFiles(changed, [proof]))

  const reviewId = pending.profile.review_id
  await admin.expect(path, 'PATCH', 204, { reviewId, status: 'rejected', note: 'Submit the revised licence.' })
  await doctor.login(demoAccounts.doctor)
  const rejected = await doctor.json<DoctorWorkspace>('/workspace')
  const retry = { ...changed, reviewId: rejected.profile.review_id }
  await doctor.expect('/profile', 'PATCH', 400, retry)
  await doctor.expect('/profile', 'PATCH', 204, profileWithFiles(retry, [proof]))
  const latest = await doctor.json<DoctorWorkspace>('/workspace')
  const approval = { status: 'verified', confirmed: true, confirmationReference: 'DEMO-456' }
  await admin.expect(path, 'PATCH', 409, { ...approval, reviewId })
  await doctor.expect(chart, 'GET', 403)
  await admin.expect(path, 'PATCH', 204, { ...approval, reviewId: latest.profile.review_id })
  await doctor.expect(chart, 'GET', 200)
})

test('documents validate format and remain accessible only to the owner and authorized clinician', async t => {
  const f = await fixture(t)
  const { patient, doctor, admin } = await mainAccounts(f)
  const stranger = f.client()
  await stranger.expect('/auth/register','POST',201,patientIdentity)
  const headers = { 'Content-Type': 'application/pdf', 'X-File-Name': 'demo-report.pdf' }
  await patient.expect('/records','POST',415,Buffer.from('not a document'),headers)
  await patient.expect('/records','POST',415,samplePdf(),{ ...headers, 'X-File-Name': 'wrong.png' })
  await patient.expect('/records','POST',400,samplePdf(),{ ...headers, 'X-File-Name': '../demo.pdf' })
  const row = await (await patient.expect('/records','POST',201,samplePdf(),headers)).json() as { id: number }
  const path = '/records/' + row.id
  const downloaded = await patient.expect(path,'GET',200)
  assert.match(downloaded.headers.get('content-disposition') ?? '', /attachment/)
  assert.equal(downloaded.headers.get('cache-control'),'no-store')
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),samplePdf())
  await doctor.expect(path,'GET',200)
  await stranger.expect(path,'GET',403)
  await admin.expect(path,'GET',403)
  const data = await patient.json<PatientWorkspace>('/workspace')
  await patient.expect('/consent/' + data.contacts[0].id,'PUT',204,{ granted: false })
  await doctor.expect(path,'GET',403)
  await patient.expect(path,'DELETE',204)
  await patient.expect(path,'GET',404)
})

test('availability and booking enforce conflicts; appointment participants confirm, reschedule and cancel', async t => {
  const f = await fixture(t)
  const { patient, doctor, admin } = await mainAccounts(f)
  const second = f.client()
  await second.login({ email: 'baraka@tiba.example', password: secondaryDemoPassword })
  const clinician = await doctor.json<DoctorWorkspace & { viewer: number }>('/workspace')
  const pending = clinician.assignments.find(item => item.status === 'pending')!
  await doctor.expect('/assignments/' + pending.id,'PATCH',204,{ action: 'accept' })
  const active = (await patient.json<PatientWorkspace>('/workspace')).appointments.find(item => item.status === 'confirmed')!
  await second.expect('/appointments','POST',409,{ doctorId: clinician.viewer, slotId: active.slot_id })
  const times = await patient.json<Slot[]>('/availability/' + clinician.viewer)
  const future = Date.now() + 20 * 86_400_000
  const created = await doctor.json<{ id: number }>('/availability','POST',201,{ startsAt: future, minutes: 30, method: 'online' })
  await doctor.expect('/availability','POST',409,{ startsAt: future + 60_000, minutes: 30, method: 'online' })
  const requested = await patient.json<{ id: number }>('/appointments','POST',201,{ doctorId: clinician.viewer, slotId: created.id, reason: 'Fictional note' })
  const url = '/appointments/' + requested.id
  await patient.expect(url,'PATCH',409,{ action: 'confirm' })
  await doctor.expect(url,'PATCH',204,{ action: 'confirm' })
  await patient.expect(url + '/room','GET',200)
  await doctor.expect(url,'PATCH',204,{ action: 'reschedule', slotId: times[0].id })
  const refreshed = await patient.json<PatientWorkspace>('/workspace')
  const replacement = refreshed.appointments.find(item => item.slot_id === times[0].id)!
  assert.equal(replacement.status,'pending')
  assert.equal(refreshed.appointments.find(item => item.id === requested.id)?.status,'cancelled')
  await patient.expect('/appointments/' + replacement.id,'PATCH',204,{ action: 'confirm' })
  const adminData = await admin.json<AdminWorkspace>('/workspace')
  assert.equal(adminData.appointments.find(item => item.id === replacement.id)?.reason,undefined)
  await admin.expect('/admin/appointments/' + replacement.id,'PATCH',204,{ action: 'cancel' })
  assert.equal((await patient.json<PatientWorkspace>('/workspace')).appointments.find(item => item.id === replacement.id)?.status,'cancelled')
})

test('simulated prescription and consultation writes require consent and notify the patient', async t => {
  const f = await fixture(t)
  const { patient, doctor, admin } = await mainAccounts(f)
  const data = await patient.json<PatientWorkspace & { viewer: number }>('/workspace')
  const path = '/patients/' + data.viewer
  const prescription = { item: 'Placeholder item B', instructions: 'Follow up during the next sample visit.' }
  await admin.expect(path + '/prescriptions','POST',403,prescription)
  await doctor.expect(path + '/consultations','POST',201,{ summary: 'Fictional review completed.', followUp: 'Sample follow-up.' })
  await doctor.expect(path + '/prescriptions','POST',201,prescription)
  await doctor.expect(path + '/treatments','POST',201,{ title: 'Demo follow-up event', date: '2030-01-01' })
  const refreshed = await patient.json<PatientWorkspace>('/workspace')
  assert.ok(refreshed.prescriptions.some(item => item.item === prescription.item))
  assert.ok(refreshed.notices.some(item => item.title === 'Fictional prescription added' && !item.read_at))
  assert.ok(refreshed.treatments.some(item => item.title === 'Demo follow-up event'))
  await patient.expect('/consent/' + data.contacts[0].id,'PUT',204,{ granted: false })
  await doctor.expect(path + '/prescriptions','POST',403,prescription)
})

test('decline preserves primary care and accepting a transfer withdraws old permissions', async t => {
  const f = await fixture(t)
  const { patient, doctor } = await mainAccounts(f)
  const other = f.client()
  await other.login({ email: 'nyambura@tiba.example', password: secondaryDemoPassword })
  const data = await patient.json<PatientWorkspace & { viewer: number }>('/workspace')
  const otherId = (await other.json<DoctorWorkspace & { viewer: number }>('/workspace')).viewer
  const request = () => patient.json<{ id: number }>('/assignments','POST',201,{ doctorId: otherId })
  const denied = await request()
  await other.expect('/assignments/' + denied.id,'PATCH',204,{ action: 'decline', note: 'Fictional reason' })
  let refreshed = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(refreshed.assignments[0].status,'declined')
  assert.equal(refreshed.assignments.filter(item => item.status === 'active').length,1)
  await doctor.expect('/patients/' + data.viewer + '/chart','GET',200)
  const moved = await request()
  await other.expect('/assignments/' + moved.id,'PATCH',204,{ action: 'accept' })
  refreshed = await patient.json('/workspace')
  assert.deepEqual(refreshed.assignments.filter(item => item.status === 'active').map(item => item.doctor_id),[otherId])
  assert.ok(refreshed.appointments.some(item => item.status === 'cancelled'))
  await doctor.expect('/patients/' + data.viewer + '/chart','GET',403)
  await other.expect('/patients/' + data.viewer + '/chart','GET',403)
  await patient.expect('/consent/' + otherId,'PUT',204,{ granted: true })
  await other.expect('/patients/' + data.viewer + '/chart','GET',200)
})

test('specialist referrals create a separate relationship with patient-controlled chart access', async t => {
  const f = await fixture(t)
  const { patient, doctor } = await mainAccounts(f)
  const specialist = f.client()
  await specialist.login({ email: 'bara@tiba.example', password: secondaryDemoPassword })
  const data = await patient.json<PatientWorkspace & { viewer: number }>('/workspace')
  const clinician = await specialist.json<DoctorWorkspace & { viewer: number }>('/workspace')
  const path = '/patients/' + data.viewer + '/chart'
  const referral = await doctor.json<{ id: number }>('/patients/' + data.viewer + '/referrals','POST',201,
    { targetId: clinician.viewer, reason: 'Fictional specialist review.' })
  await specialist.expect(path,'GET',403)
  await patient.expect('/referrals/' + referral.id,'PATCH',204,{ action: 'accepted' })
  await specialist.expect(path,'GET',403)
  await patient.expect('/consent/' + clinician.viewer,'PUT',204,{ granted: true })
  await specialist.expect(path,'GET',200)
  const after = await patient.json<PatientWorkspace>('/workspace')
  assert.equal(after.assignments.find(item => item.status === 'active')?.id,data.assignments.find(item => item.status === 'active')?.id)
  const primaryBooking = after.appointments.find(item => item.status === 'confirmed')!
  const conflict = (await patient.json<Slot[]>('/availability/' + clinician.viewer)).find(slot => slot.starts_at === primaryBooking.starts_at)!
  await patient.expect('/appointments','POST',409,{ slotId: conflict.id, doctorId: clinician.viewer })
  await patient.expect('/referrals/' + referral.id,'PATCH',204,{ action: 'closed' })
  await specialist.expect(path,'GET',403)
})

test('role gates, origin checks, messaging, account access and support persist operational changes', async t => {
  const f = await fixture(t)
  const { patient, doctor, admin } = await mainAccounts(f)
  const pd = await patient.json<PatientWorkspace & { viewer: number }>('/workspace')
  const recipient = pd.contacts[0].id
  await patient.expect('/admin/settings','PATCH',403,{ registrationOpen: false,demoLabel: 'Fictional demo' })
  await patient.expect('/messages/' + recipient,'POST',403,{ body: 'Foreign request' },{ Origin: 'https://other.example' })
  await patient.expect('/messages/' + recipient,'POST',201,{ body: 'Fictional secure message.' },{ Origin: f.origin })
  const thread = await doctor.json<{ body: string }[]>('/messages/' + pd.viewer)
  assert.ok(thread.some(item => item.body === 'Fictional secure message.'))
  await admin.expect('/messages/' + pd.viewer,'GET',403)
  const submitted = await patient.json<{ id: number }>('/complaints','POST',201,{ category: 'Privacy', summary: 'Fictional support case.' })
  await admin.expect('/admin/complaints/' + submitted.id,'PATCH',204,{ status: 'resolved', response: 'Fictional response.' })
  assert.equal((await patient.json<PatientWorkspace>('/workspace')).complaints[0].response,'Fictional response.')
  await admin.expect('/admin/accounts/' + pd.viewer,'PATCH',204,{ active: false })
  await patient.expect('/workspace','GET',401)
  await admin.expect('/admin/accounts/' + pd.viewer,'PATCH',204,{ active: true })
  await patient.login(demoAccounts.patient)
  await admin.expect('/admin/settings','PATCH',204,{ registrationOpen: false, demoLabel: 'Local training workspace' })
  await f.client().expect('/auth/register','POST',403,patientIdentity)
  assert.equal((await admin.json<AdminWorkspace>('/workspace')).settings.demoLabel,'Local training workspace')
})

test('migrations and committed clinical changes survive opening the SQLite file again', async t => {
  const directory = mkdtempSync(join(tmpdir(),'tiba-test-'))
  const path = join(directory,'persistence.sqlite')
  try {
    const db = new Database(path)
    assert.equal(await seedDemo(db),true)
    assert.equal(await seedDemo(db),false)
    const patient = db.get<{ id: number }>('SELECT id FROM users WHERE email = ?',demoAccounts.patient.email)!
    db.transaction(() => db.run("INSERT INTO symptom_entries (patient_id,description,severity,occurred_on) VALUES (?,'Persistent fictional entry',4,'2030-03-01')",patient.id))
    db.close()
    const reopened = new Database(path)
    try {
      assert.ok(reopened.get("SELECT id FROM symptom_entries WHERE description = 'Persistent fictional entry'"))
      assert.ok(reopened.get("SELECT name FROM schema_migrations WHERE name = '001-initial.sql'"))
      assert.equal(await seedDemo(reopened,true),true)
      assert.equal(reopened.get("SELECT id FROM symptom_entries WHERE description = 'Persistent fictional entry'"),undefined)
    } finally { reopened.close() }
  } finally { rmSync(directory,{ recursive: true, force: true }) }
})
