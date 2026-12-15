import { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../database.ts'
import { canCareFor, hasGrant, verified, requireChart } from '../access.ts'
import { doctorFields, gate, idOf, line, optional, patientCancerType, patientFields, recordId, requireThat, userOf } from '../http.ts'
import { audit, notice } from '../events.ts'
import { directory, patientProfile, timeline } from '../queries.ts'
import { hasCredentialDocuments, submitCredentials } from '../credentials.ts'
import { profileUpload, readProfile } from '../profile-upload.ts'
import { credentialFields } from '../../shared/catalog.ts'
import type { Role } from '../../shared/types.ts'

type AssignmentRow = { id: number; patient_id: number; doctor_id: number; status: string }
const professionalProfile = z.object({ name: line(100).min(2), ...doctorFields, reviewId: recordId.optional() })

export function careRoutes(db: Database) {
  const router = Router()
  router.get('/directory', gate('patient','doctor'), (_req, res) => res.json(directory(db)))
  router.patch('/profile', gate('patient','doctor'), profileUpload, async (req, res) => {
    const user = userOf(req)
    const submission = user.role === 'doctor' ? await readProfile(req, professionalProfile) : null
    db.transaction(() => {
      if (!submission) {
        const body = z.object({ name: line(100).min(2), ...patientFields }).parse(req.body)
        db.run('UPDATE users SET name = ? WHERE id = ?', body.name, user.id)
        db.run('UPDATE patient_profiles SET county = ?, sex = ?, cancer_type = ?, background = ?, communications = ? WHERE user_id = ?',
          body.county, body.sex, patientCancerType(body), body.background, body.communications, user.id)
      } else {
        const { data: body, documents } = submission
        const before = db.get<Record<typeof credentialFields[number], string>>(
          `SELECT u.name,d.registration,d.qualifications,d.specialty,d.hospital,d.county
           FROM doctor_profiles d JOIN users u ON u.id = d.user_id WHERE d.user_id = ?`, user.id)!
        const review = db.get<{ id: number; status: string }>(
          'SELECT id,status FROM credential_reviews WHERE doctor_id = ? ORDER BY id DESC LIMIT 1', user.id)!
        requireThat(body.reviewId === undefined || body.reviewId === review.id, 409, 'Your review has changed. Reload your profile and try again.')
        const changed = credentialFields.some(key => body[key] !== before[key])
        if (changed || documents.length || review.status === 'rejected' || !hasCredentialDocuments(db, review.id)) {
          submitCredentials(db, user.id, documents)
        }
        db.run('UPDATE users SET name = ? WHERE id = ?', body.name, user.id)
        db.run('UPDATE doctor_profiles SET county = ?, specialty = ?, hospital = ?, registration = ?, qualifications = ?, bio = ?, method = ? WHERE user_id = ?',
          body.county, body.specialty, body.hospital, body.registration, body.qualifications, body.bio, body.method, user.id)
      }
      audit(db, user.id, 'profile.updated', 'user', user.id)
    })
    res.status(204).end()
  })

  router.post('/assignments', gate('patient'), (req, res) => {
    const patient = userOf(req).id
    const { doctorId } = z.object({ doctorId: recordId }).parse(req.body)
    const id = db.transaction(() => {
      verified(db, doctorId)
      requireThat(!db.get("SELECT id FROM assignments WHERE patient_id = ? AND status = 'pending'", patient), 409, 'You already have a pending primary oncologist request.')
      requireThat(!db.get("SELECT id FROM assignments WHERE patient_id = ? AND doctor_id = ? AND status = 'active'", patient, doctorId),
        409, 'This is already your primary oncologist.')
      const { id } = db.run("INSERT INTO assignments (patient_id,doctor_id,status) VALUES (?,?,'pending')", patient, doctorId)
      notice(db, doctorId, 'New patient request', 'A patient has requested you as their primary oncologist.', 'patients')
      audit(db, patient, 'assignment.requested', 'assignment', id)
      return id
    })
    res.status(201).json({ id })
  })

  router.patch('/assignments/:id', gate('patient','doctor'), (req, res) => {
    const user = userOf(req)
    const id = idOf(req.params.id)
    const { action, note } = z.object({ action: z.enum(['accept','decline','withdraw']), note: optional(300) }).parse(req.body)
    db.transaction(() => {
      const assignment = db.get<AssignmentRow>('SELECT * FROM assignments WHERE id = ?', id)
      requireThat(assignment, 404, 'The request could not be found.')
      if (user.role === 'patient') {
        requireThat(user.id === assignment.patient_id && action === 'withdraw', 403, 'You can only withdraw your own request.')
      } else {
        verified(db, user.id)
        requireThat(user.id === assignment.doctor_id && action !== 'withdraw', 403, 'This request was sent to another oncologist.')
      }
      requireThat(assignment.status === 'pending', 409, 'This request has already been decided.')
      if (action === 'accept') {
        requireThat(db.get('SELECT id FROM users WHERE id = ? AND active = 1', assignment.patient_id), 409, 'This patient account is disabled.')
        const previous = db.get<AssignmentRow>("SELECT * FROM assignments WHERE patient_id = ? AND status = 'active'", assignment.patient_id)
        if (previous) {
          db.run("UPDATE assignments SET status = 'closed',updated_at = CURRENT_TIMESTAMP WHERE id = ?", previous.id)
          if (hasGrant(db, assignment.patient_id, previous.doctor_id))
            db.run('INSERT INTO consent_records (patient_id,doctor_id,granted) VALUES (?,?,0)', assignment.patient_id, previous.doctor_id)
          db.run(`UPDATE appointments SET status = 'cancelled',updated_at = CURRENT_TIMESTAMP WHERE patient_id = ?
            AND doctor_id = ? AND status IN ('confirmed','pending') AND slot_id IN (SELECT id FROM availability WHERE starts_at > ?)`,
          assignment.patient_id, previous.doctor_id, Date.now())
          notice(db, previous.doctor_id, 'Primary care assignment ended', 'Future appointments tied to the previous assignment were cancelled.', 'patients')
          audit(db, user.id, 'assignment.closed_after_transfer', 'assignment', previous.id)
        }
      }
      const status = { accept: 'active', decline: 'declined', withdraw: 'withdrawn' }[action]
      db.run('UPDATE assignments SET status = ?,note = ?,updated_at = CURRENT_TIMESTAMP WHERE id = ?', status, note, id)
      if (action === 'withdraw') notice(db, assignment.doctor_id, 'Patient request withdrawn', 'A pending primary care request was withdrawn.', 'patients')
      if (action === 'accept') notice(db, assignment.patient_id, 'Primary oncologist confirmed', 'Manage record sharing with your new oncologist in Profile & privacy.', 'settings')
      if (action === 'decline') notice(db, assignment.patient_id, 'Primary request declined', 'Find alternate verified oncologists in the directory.', 'find')
      audit(db, user.id, 'assignment.' + status, 'assignment', id)
    })
    res.status(204).end()
  })

  router.put('/consent/:doctor', gate('patient'), (req, res) => {
    const patient = userOf(req).id
    const doctor = idOf(req.params.doctor)
    const { granted } = z.object({ granted: z.boolean() }).parse(req.body)
    db.transaction(() => {
      requireThat(canCareFor(db, patient, doctor), 403, 'Record sharing is available for your current care team.')
      if (hasGrant(db, patient, doctor) === granted) return
      const { id } = db.run('INSERT INTO consent_records (patient_id,doctor_id,granted) VALUES (?,?,?)', patient, doctor, Number(granted))
      notice(db, doctor, granted ? 'Record sharing granted' : 'Record sharing withdrawn',
        'A patient updated your permission to access their chart.', 'patients')
      audit(db, patient, granted ? 'consent.granted' : 'consent.withdrawn', 'consent', id)
    })
    res.status(204).end()
  })

  router.get('/patients/:patient/chart', gate('doctor'), (req, res) => {
    const user = userOf(req)
    const patientId = idOf(req.params.patient)
    requireChart(db, user, patientId)
    const patient = db.get<{ id: number; name: string }>('SELECT id,name FROM users WHERE id = ?', patientId)
    audit(db, user.id, 'chart.viewed', 'patient', patientId)
    res.json({ patient, profile: patientProfile(db, patientId), ...timeline(db, patientId) })
  })

  const chargeKinds = ['consultations','prescriptions','referrals','treatments'] as const
  router.post('/patients/:patient/:kind', gate('doctor'), (req, res) => {
    const user = userOf(req)
    const patient = idOf(req.params.patient)
    const kind = z.enum(chargeKinds).parse(req.params.kind)
    const id = db.transaction(() => {
      requireChart(db, user, patient)
      let result: { id: number }
      let title: string
      if (kind === 'consultations') {
        const body = z.object({ summary: line(4000), followUp: optional(2500) }).parse(req.body)
        result = db.run('INSERT INTO consultations (patient_id,doctor_id,summary,follow_up) VALUES (?,?,?,?)', patient, user.id, body.summary, body.followUp)
        title = 'Consultation summary added'
      } else if (kind === 'prescriptions') {
        const body = z.object({ item: line(160), instructions: line(2000) }).parse(req.body)
        result = db.run('INSERT INTO prescriptions (patient_id,doctor_id,item,instructions) VALUES (?,?,?,?)', patient, user.id, body.item, body.instructions)
        title = 'Fictional prescription added'
      } else if (kind === 'referrals') {
        const body = z.object({ targetId: recordId, reason: line(1200) }).parse(req.body)
        requireThat(body.targetId !== user.id, 400, 'Choose a different specialist.')
        verified(db, body.targetId)
        requireThat(!canCareFor(db, patient, body.targetId) && !db.get(
          "SELECT id FROM referrals WHERE patient_id = ? AND target_id = ? AND status = 'pending'", patient, body.targetId),
        409, 'This specialist already has a care relationship or a pending referral.')
        result = db.run('INSERT INTO referrals (patient_id,doctor_id,target_id,reason) VALUES (?,?,?,?)', patient, user.id, body.targetId, body.reason)
        title = 'Specialist referral available'
      } else {
        const body = z.object({ title: line(140), date: z.iso.date(), notes: optional(1200) }).parse(req.body)
        result = db.run('INSERT INTO treatment_events (patient_id,title,occurs_on,notes) VALUES (?,?,?,?)', patient, body.title, body.date, body.notes)
        title = 'Treatment calendar updated'
      }
      const section = kind === 'treatments' ? 'calendar' : kind
      notice(db, patient, title, 'Open your care plan to review this update.', 'care/' + section)
      audit(db, user.id, kind + '.created', kind, result.id)
      return result.id
    })
    res.status(201).json({ id })
  })

  router.patch('/referrals/:id', gate('patient'), (req, res) => {
    const patient = userOf(req).id
    const id = idOf(req.params.id)
    const { action } = z.object({ action: z.enum(['accepted','declined','closed']) }).parse(req.body)
    db.transaction(() => {
      const row = db.get<{ target_id: number; doctor_id: number; status: string }>('SELECT * FROM referrals WHERE id = ? AND patient_id = ?', id, patient)
      requireThat(row, 404, 'Referral not found.')
      requireThat(action === 'closed' ? row.status === 'accepted' : row.status === 'pending', 409, 'The referral has already changed.')
      if (action === 'accepted') verified(db, row.target_id)
      if (action === 'closed' && hasGrant(db, patient, row.target_id) && !db.get(
        "SELECT id FROM assignments WHERE patient_id = ? AND doctor_id = ? AND status = 'active'", patient, row.target_id,
      )) db.run('INSERT INTO consent_records (patient_id,doctor_id,granted) VALUES (?,?,0)', patient, row.target_id)
      db.run('UPDATE referrals SET status = ? WHERE id = ?', action, id)
      notice(db, row.doctor_id, 'Referral updated', 'A patient updated a specialist referral.', 'patients')
      if (action !== 'declined') notice(db, row.target_id, 'Referral ' + action, 'A patient updated a specialist referral involving your account.', 'patients')
      audit(db, patient, 'referral.' + action, 'referral', id)
    })
    res.status(204).end()
  })

  router.post('/symptoms', gate('patient'), (req, res) => {
    const patient = userOf(req).id
    const body = z.object({ description: line(1500), severity: z.number().int().min(1).max(10), date: z.iso.date() }).parse(req.body)
    const id = db.transaction(() => {
      const { id } = db.run('INSERT INTO symptom_entries (patient_id,description,severity,occurred_on) VALUES (?,?,?,?)',
        patient, body.description, body.severity, body.date)
      audit(db, patient, 'symptom.recorded', 'symptom', id)
      return id
    })
    res.status(201).json({ id })
  })
  return router
}
