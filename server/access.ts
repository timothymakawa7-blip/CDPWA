import type { Database } from './database.ts'
import { requireThat } from './http.ts'
import type { Contact, User } from '../shared/types.ts'

export const latestReview = '(SELECT status FROM credential_reviews WHERE doctor_id = u.id ORDER BY id DESC LIMIT 1)'
export const isVerified = (db: Database, doctor: number) => !!db.get(
  `SELECT u.id FROM users u WHERE u.id = ? AND u.role = 'doctor' AND u.active = 1 AND ${latestReview} = 'verified'`, doctor,
)
export const verified = (db: Database, doctor: number) =>
  requireThat(isVerified(db, doctor), 403, 'This action requires an active, demo-verified oncologist.')

export const canCareFor = (db: Database, patient: number, doctor: number) => isVerified(db, doctor) && !!db.get(
  `SELECT id FROM users WHERE id = ? AND active = 1 AND role = 'patient' AND (
    EXISTS (SELECT 1 FROM assignments WHERE patient_id = users.id AND doctor_id = ? AND status = 'active')
    OR EXISTS (SELECT 1 FROM referrals WHERE patient_id = users.id AND target_id = ? AND status = 'accepted')
  )`, patient, doctor, doctor,
)
export const hasGrant = (db: Database, patient: number, doctor: number) => db.get<{ granted: number }>(
  'SELECT granted FROM consent_records WHERE patient_id = ? AND doctor_id = ? ORDER BY id DESC LIMIT 1', patient, doctor,
)?.granted === 1
export const chartAllowed = (db: Database, user: User, patient: number) =>
  user.role === 'patient' ? user.id === patient : user.role === 'doctor' && canCareFor(db, patient, user.id) && hasGrant(db, patient, user.id)
export const requireChart = (db: Database, user: User, patient: number) =>
  requireThat(chartAllowed(db, user, patient), 403, 'This record requires a current care relationship and the patient’s permission.')

export function contactsOf(db: Database, user: User): Contact[] {
  if (user.role === 'admin') return []
  if (user.role === 'patient') {
    return db.all<Contact>(`
      SELECT u.id,u.name,u.role,COALESCE((SELECT granted FROM consent_records
        WHERE patient_id = ? AND doctor_id = u.id ORDER BY id DESC LIMIT 1),0) can_share
      FROM users u WHERE u.role = 'doctor' AND u.active = 1 AND ${latestReview} = 'verified' AND (
        EXISTS (SELECT 1 FROM assignments WHERE patient_id = ? AND doctor_id = u.id AND status = 'active')
        OR EXISTS (SELECT 1 FROM referrals WHERE patient_id = ? AND target_id = u.id AND status = 'accepted')
      ) ORDER BY u.name`, user.id, user.id, user.id)
  }
  if (!isVerified(db, user.id)) return []
  return db.all<Contact>(`
    SELECT u.id,u.name,u.role,COALESCE((SELECT granted FROM consent_records
      WHERE patient_id = u.id AND doctor_id = ? ORDER BY id DESC LIMIT 1),0) can_share
    FROM users u WHERE u.role = 'patient' AND u.active = 1 AND (
      EXISTS (SELECT 1 FROM assignments WHERE patient_id = u.id AND doctor_id = ? AND status = 'active')
      OR EXISTS (SELECT 1 FROM referrals WHERE patient_id = u.id AND target_id = ? AND status = 'accepted')
    ) ORDER BY u.name`, user.id, user.id, user.id)
}
