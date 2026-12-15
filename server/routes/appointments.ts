import { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../database.ts'
import { canCareFor, verified } from '../access.ts'
import { gate, idOf, optional, recordId, requireThat, userOf } from '../http.ts'
import { audit, notice } from '../events.ts'
import { slotsOf } from '../queries.ts'
import { methods } from '../../shared/catalog.ts'
import type { Method, Slot } from '../../shared/types.ts'

type Booking = { id: number; patient_id: number; doctor_id: number; starts_at: number; ends_at: number;
  method: Method; slot_id: number; status: string; proposed_by: number; reason: string }
const activeStates = ['pending','confirmed']

export function appointmentRoutes(db: Database) {
  const router = Router()
  const booking = (id: number) => db.get<Booking>(`SELECT a.*,s.method,s.starts_at,s.ends_at FROM appointments a
    JOIN availability s ON s.id = a.slot_id WHERE a.id = ?`, id)

  function validateSlot(slotId: number, patient: number, doctor: number, existing: number | null = null) {
    const slot = db.get<Slot>(`SELECT s.* FROM availability s JOIN doctor_profiles d ON d.user_id = s.doctor_id
      WHERE s.id = ? AND s.doctor_id = ? AND s.retired = 0 AND (d.method = 'both' OR d.method = s.method)`, slotId, doctor)
    requireThat(slot && slot.starts_at > Date.now(), 409, 'This time is no longer available.')
    const conflict = db.get(`SELECT a.id FROM appointments a JOIN availability s ON s.id = a.slot_id
      WHERE (a.patient_id = ? OR a.doctor_id = ?) AND a.id <> ? AND a.status IN ('pending','confirmed')
      AND s.starts_at < ? AND s.ends_at > ? LIMIT 1`, patient, doctor, existing ?? -1, slot.ends_at, slot.starts_at)
    requireThat(!conflict, 409, 'This time overlaps an existing appointment.')
    return slot
  }

  router.get('/availability/:doctor', gate('patient','doctor'), (req, res) => {
    const doctor = idOf(req.params.doctor)
    verified(db, doctor)
    res.json(slotsOf(db, doctor))
  })
  router.post('/availability', gate('doctor'), (req, res) => {
    const doctor = userOf(req).id
    const { method, startsAt, minutes } = z.object({
      method: z.enum(methods), startsAt: z.number().int(), minutes: z.number().int().min(15).max(180),
    }).parse(req.body)
    requireThat(startsAt > Date.now() && startsAt < Date.now() + 366 * 86_400_000, 400, 'Choose a future time within one year.')
    const endsAt = startsAt + minutes * 60_000
    const id = db.transaction(() => {
      verified(db, doctor)
      const profile = db.get<{ method: string }>('SELECT method FROM doctor_profiles WHERE user_id = ?', doctor)!
      requireThat(profile.method === 'both' || profile.method === method, 400, 'Choose a method enabled in your professional profile.')
      requireThat(!db.get('SELECT id FROM availability WHERE doctor_id = ? AND retired = 0 AND starts_at < ? AND ends_at > ?', doctor, endsAt, startsAt),
        409, 'This time overlaps another availability slot.')
      const { id } = db.run('INSERT INTO availability (doctor_id,method,starts_at,ends_at) VALUES (?,?,?,?)', doctor, method, startsAt, endsAt)
      audit(db, doctor, 'availability.added', 'availability', id)
      return id
    })
    res.status(201).json({ id })
  })
  router.delete('/availability/:id', gate('doctor'), (req, res) => {
    const doctor = userOf(req).id
    const id = idOf(req.params.id)
    db.transaction(() => {
      verified(db, doctor)
      requireThat(db.get('SELECT id FROM availability WHERE id = ? AND doctor_id = ? AND retired = 0', id, doctor), 404, 'Time slot not found.')
      requireThat(!db.get("SELECT id FROM appointments WHERE slot_id = ? AND status IN ('pending','confirmed')", id), 409, 'Cancel the active booking before removing this time.')
      db.run('UPDATE availability SET retired = 1 WHERE id = ?', id)
      audit(db, doctor, 'availability.removed', 'availability', id)
    })
    res.status(204).end()
  })
  router.post('/appointments', gate('patient'), (req, res) => {
    const patient = userOf(req).id
    const { doctorId, slotId, reason } = z.object({ doctorId: recordId, slotId: recordId, reason: optional(300) }).parse(req.body)
    const id = db.transaction(() => {
      requireThat(canCareFor(db, patient, doctorId), 403, 'Choose an oncologist in your current care team.')
      validateSlot(slotId, patient, doctorId)
      const { id } = db.run("INSERT INTO appointments (patient_id,doctor_id,slot_id,proposed_by,status,reason) VALUES (?,?,?,?,'pending',?)",
        patient, doctorId, slotId, patient, reason)
      notice(db, doctorId, 'Appointment request received', 'Open Appointments to confirm or decline the proposed time.', 'appointments')
      audit(db, patient, 'appointment.requested', 'appointment', id)
      return id
    })
    res.status(201).json({ id })
  })

  router.patch('/appointments/:id', gate('patient','doctor'), (req, res) => {
    const user = userOf(req)
    const id = idOf(req.params.id)
    const body = z.object({ action: z.enum(['confirm','decline','reschedule','cancel','complete']), slotId: recordId.optional() }).parse(req.body)
    db.transaction(() => {
      const row = booking(id)
      requireThat(row && (user.role === 'patient' ? row.patient_id : row.doctor_id) === user.id, 404, 'Appointment not found.')
      requireThat(activeStates.includes(row.status), 409, 'This appointment is no longer open.')
      if (user.role === 'doctor') verified(db, user.id)
      if (['confirm','reschedule'].includes(body.action))
        requireThat(canCareFor(db, row.patient_id, row.doctor_id), 403, 'This appointment requires a current care relationship.')
      if (body.action === 'complete') {
        requireThat(user.role === 'doctor' && row.status === 'confirmed' && row.starts_at <= Date.now(), 409, 'A verified clinician can complete a confirmed appointment after it starts.')
      } else if (body.action === 'confirm' || body.action === 'decline') {
        requireThat(row.status === 'pending' && row.proposed_by !== user.id && row.starts_at > Date.now(), 409, 'Only the other participant can respond to a future proposal.')
      } else if (body.action === 'reschedule') {
        requireThat(body.slotId && body.slotId !== row.slot_id && row.starts_at > Date.now(), 400, 'Choose a different future slot.')
        validateSlot(body.slotId, row.patient_id, row.doctor_id, id)
      }
      const other = user.id === row.patient_id ? row.doctor_id : row.patient_id
      const status = { confirm: 'confirmed', decline: 'declined', reschedule: 'cancelled', cancel: 'cancelled', complete: 'completed' }[body.action]
      db.run('UPDATE appointments SET status = ?,updated_at = CURRENT_TIMESTAMP WHERE id = ?', status, id)
      if (body.action === 'reschedule' && body.slotId) {
        const next = db.run("INSERT INTO appointments (patient_id,doctor_id,slot_id,proposed_by,status,reason) VALUES (?,?,?,?,'pending',?)",
          row.patient_id, row.doctor_id, body.slotId, user.id, row.reason)
        audit(db, user.id, 'appointment.replacement_proposed', 'appointment', next.id)
      }
      notice(db, other, body.action === 'reschedule' ? 'New appointment time proposed' : 'Appointment ' + status,
        'Open Appointments to review the latest status.', 'appointments')
      audit(db, user.id, 'appointment.' + body.action, 'appointment', id)
    })
    res.status(204).end()
  })

  router.get('/appointments/:id/room', gate('patient','doctor'), (req, res) => {
    const user = userOf(req)
    const id = idOf(req.params.id)
    const row = booking(id)
    requireThat(row && (user.role === 'patient' ? row.patient_id : row.doctor_id) === user.id, 404, 'Appointment not found.')
    requireThat(row.status === 'confirmed' && row.method === 'online' && row.ends_at > Date.now() &&
      canCareFor(db, row.patient_id, row.doctor_id), 403, 'A confirmed online appointment with your current care team is required.')
    audit(db, user.id, 'appointment.simulated_room_opened', 'appointment', id)
    res.json({ id, startsAt: row.starts_at, simulated: true })
  })
  return router
}
