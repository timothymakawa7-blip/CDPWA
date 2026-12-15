import { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../database.ts'
import { gate, idOf, line, optional, recordId, requireThat, userOf } from '../http.ts'
import { hasCredentialDocuments } from '../credentials.ts'
import { audit, notice } from '../events.ts'

export function adminRoutes(db: Database) {
  const router = Router()
  router.use(gate('admin'))
  router.patch('/credentials/:doctor', (req, res) => {
    const admin = userOf(req).id
    const doctor = idOf(req.params.doctor)
    const { reviewId, status, note, confirmed, confirmationReference } = z.object({
      reviewId: recordId,
      status: z.enum(['verified','rejected','suspended']),
      note: optional(600),
      confirmed: z.boolean().optional(),
      confirmationReference: optional(160),
    }).parse(req.body)
    db.transaction(() => {
      const prior = db.get<{ id: number; status: string; submission_id: number | null }>(
        'SELECT id,status,submission_id FROM credential_reviews WHERE doctor_id = ? ORDER BY id DESC LIMIT 1', doctor)
      requireThat(prior, 404, 'Credential submission not found.')
      requireThat(prior.id === reviewId, 409, 'The submission changed. Reopen the latest review.')
      requireThat(prior.status !== status, 409, 'The account already has this review status.')
      if (status === 'verified') {
        requireThat(prior.status === 'pending', 409, 'A new submission is required for approval.')
        requireThat(hasCredentialDocuments(db, reviewId), 400, 'The oncologist must upload credentials before approval.')
        requireThat(confirmed && confirmationReference, 400, 'Confirm the Ministry of Health check and enter its reference.')
      }
      const { id } = db.run(`INSERT INTO credential_reviews
        (doctor_id,status,note,reviewed_by,submission_id,confirmation_reference) VALUES (?,?,?,?,?,?)`,
        doctor, status, note, admin, prior.submission_id ?? prior.id, status === 'verified' ? confirmationReference : null)
      if (status === 'suspended' || status === 'rejected') db.run('DELETE FROM sessions WHERE user_id = ?', doctor)
      notice(db, doctor, 'Demo credential review updated', 'Open Professional profile to see the outcome of the simulated review.', 'settings')
      audit(db, admin, 'credential.' + status, 'credential_review', id)
    })
    res.status(204).end()
  })
  router.patch('/accounts/:id', (req, res) => {
    const admin = userOf(req).id
    const id = idOf(req.params.id)
    const { active } = z.object({ active: z.boolean() }).parse(req.body)
    db.transaction(() => {
      const account = db.get<{ role: string }>('SELECT role FROM users WHERE id = ?', id)
      requireThat(account, 404, 'Account not found.')
      requireThat(account.role !== 'admin', 403, 'Administrator access is managed outside this demo.')
      db.run('UPDATE users SET active = ? WHERE id = ?', Number(active), id)
      if (!active) db.run('DELETE FROM sessions WHERE user_id = ?', id)
      audit(db, admin, active ? 'account.enabled' : 'account.disabled', 'user', id)
    })
    res.status(204).end()
  })
  router.patch('/appointments/:id', (req, res) => {
    const admin = userOf(req).id
    const id = idOf(req.params.id)
    z.object({ action: z.literal('cancel') }).parse(req.body)
    db.transaction(() => {
      const row = db.get<{ patient_id: number; doctor_id: number }>(
        "SELECT patient_id,doctor_id FROM appointments WHERE id = ? AND status IN ('pending','confirmed')", id)
      requireThat(row, 409, 'This appointment is no longer open.')
      db.run("UPDATE appointments SET status = 'cancelled',updated_at = CURRENT_TIMESTAMP WHERE id = ?", id)
      for (const recipient of [row.patient_id, row.doctor_id])
        notice(db, recipient, 'Appointment cancelled', 'An administrator cancelled an appointment. Review it in Appointments.', 'appointments')
      audit(db, admin, 'appointment.admin_cancelled', 'appointment', id)
    })
    res.status(204).end()
  })
  router.patch('/complaints/:id', (req, res) => {
    const admin = userOf(req).id
    const id = idOf(req.params.id)
    const { status, response } = z.object({ status: z.enum(['open','in_review','resolved']), response: optional(1000) }).parse(req.body)
    db.transaction(() => {
      const row = db.get<{ user_id: number }>('SELECT user_id FROM complaints WHERE id = ?', id)
      requireThat(row, 404, 'Complaint not found.')
      db.run('UPDATE complaints SET status = ?,response = ? WHERE id = ?', status, response, id)
      notice(db, row.user_id, 'Support case updated', 'Open Help & support to view the response.', 'support')
      audit(db, admin, 'complaint.' + status, 'complaint', id)
    })
    res.status(204).end()
  })
  router.patch('/settings', (req, res) => {
    const admin = userOf(req).id
    const { registrationOpen, demoLabel } = z.object({ registrationOpen: z.boolean(), demoLabel: line(70) }).parse(req.body)
    db.transaction(() => {
      db.run("UPDATE settings SET value = ? WHERE key = 'registration_open'", String(registrationOpen))
      db.run("UPDATE settings SET value = ? WHERE key = 'demo_label'", demoLabel)
      audit(db, admin, 'settings.updated', 'settings')
    })
    res.status(204).end()
  })
  return router
}
