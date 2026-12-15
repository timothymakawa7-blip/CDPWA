import type { SQLInputValue } from 'node:sqlite'
import type { Database } from './database.ts'
import { contactsOf, latestReview } from './access.ts'
import { settingsOf } from './http.ts'
import type {
  Account, AdminWorkspace, Appointment, Assignment, Audit, Complaint, Credential, Doctor, DoctorProfile,
  DoctorWorkspace, MedicalRecord, Notice, PatientProfile, PatientWorkspace, Referral, Slot, Timeline, User, Workspace,
} from '../shared/types.ts'

export const patientProfile = (db: Database, patient: number) =>
  db.get<PatientProfile>('SELECT county,sex,cancer_type,background,communications,privacy_at FROM patient_profiles WHERE user_id = ?', patient)!

export function directory(db: Database) {
  return db.all<Doctor>(`
    WITH open_times AS (
      SELECT s.doctor_id,MIN(s.starts_at) next_slot,
        MIN(CASE WHEN s.method = 'online' THEN s.starts_at END) next_online,
        MIN(CASE WHEN s.method = 'physical' THEN s.starts_at END) next_physical
      FROM availability s JOIN doctor_profiles d ON d.user_id = s.doctor_id
      WHERE s.starts_at > ? AND s.retired = 0 AND (d.method = 'both' OR s.method = d.method)
        AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.slot_id = s.id AND a.status IN ('pending','confirmed'))
      GROUP BY s.doctor_id
    )
    SELECT u.id,u.name,d.county,d.hospital,d.specialty,d.qualifications,d.bio,d.method,d.rating,d.rating_count,
      t.next_slot,t.next_online,t.next_physical
    FROM doctor_profiles d JOIN users u ON u.id = d.user_id
    LEFT JOIN open_times t ON t.doctor_id = u.id
    WHERE u.active = 1 AND ${latestReview} = 'verified' ORDER BY u.name`, Date.now())
}
export function slotsOf(db: Database, doctor: number, includeBooked = false) {
  return db.all<Slot>(`
    SELECT s.*, EXISTS (SELECT 1 FROM appointments a WHERE a.slot_id = s.id AND a.status IN ('pending','confirmed')) booked
    FROM availability s JOIN doctor_profiles d ON d.user_id = s.doctor_id
    WHERE s.doctor_id = ? AND s.starts_at > ? AND s.retired = 0 AND (
      ? = 1 OR ((d.method = 'both' OR d.method = s.method) AND NOT EXISTS (
        SELECT 1 FROM appointments a WHERE a.slot_id = s.id AND a.status IN ('pending','confirmed')
      ))
    ) ORDER BY s.starts_at LIMIT 150`, doctor, Date.now(), Number(includeBooked))
}
export function appointmentsOf(db: Database, user: User) {
  const scope = user.role === 'patient' ? 'WHERE a.patient_id = ?' : user.role === 'doctor' ? 'WHERE a.doctor_id = ?' : ''
  const args = user.role === 'admin' ? [] : [user.id]
  return db.all<Appointment>(`
    SELECT a.id,a.patient_id,a.doctor_id,a.slot_id,a.status,a.proposed_by,p.name patient,d.name doctor,dp.hospital,
      s.method,s.starts_at,s.ends_at ${user.role === 'admin' ? '' : ',a.reason'}
    FROM appointments a JOIN users p ON p.id = a.patient_id JOIN users d ON d.id = a.doctor_id
    JOIN doctor_profiles dp ON dp.user_id = a.doctor_id JOIN availability s ON s.id = a.slot_id
    ${scope} ORDER BY s.starts_at DESC,a.id DESC`, ...args)
}
export function timeline(db: Database, patient: number): Timeline {
  return {
    records: db.all('SELECT id,name,mime,length(bytes) size,created_at FROM medical_records WHERE patient_id = ? ORDER BY id DESC', patient),
    consultations: db.all('SELECT c.summary,c.follow_up,c.created_at,u.name doctor FROM consultations c JOIN users u ON u.id = c.doctor_id WHERE c.patient_id = ? ORDER BY c.id DESC', patient),
    prescriptions: db.all('SELECT p.item,p.instructions,p.created_at,u.name doctor FROM prescriptions p JOIN users u ON u.id = p.doctor_id WHERE p.patient_id = ? ORDER BY p.id DESC', patient),
    referrals: db.all<Referral>(`SELECT r.*,s.name doctor,t.name target FROM referrals r JOIN users s ON s.id = r.doctor_id
      JOIN users t ON t.id = r.target_id WHERE r.patient_id = ? ORDER BY r.id DESC`, patient),
    symptoms: db.all('SELECT id,description,severity,occurred_on FROM symptom_entries WHERE patient_id = ? ORDER BY occurred_on DESC,id DESC', patient),
    treatments: db.all('SELECT id,title,occurs_on,notes FROM treatment_events WHERE patient_id = ? ORDER BY occurs_on,id', patient),
  }
}
function assignmentsOf(db: Database, col: 'patient_id' | 'doctor_id', args: SQLInputValue) {
  return db.all<Assignment>(`SELECT a.id,a.patient_id,a.doctor_id,a.status,a.note,a.created_at,p.name patient,d.name doctor,
    dp.specialty,dp.hospital,dp.county FROM assignments a JOIN users p ON p.id = a.patient_id
    JOIN users d ON d.id = a.doctor_id JOIN doctor_profiles dp ON dp.user_id = a.doctor_id
    WHERE a.${col} = ? ORDER BY a.id DESC`, args)
}

function withCredentialDocuments<T extends { review_id: number }>(db: Database, review: T) {
  const documents = db.all<MedicalRecord>(`SELECT d.id,d.name,d.mime,length(d.bytes) size,d.created_at
    FROM credential_reviews r JOIN credential_documents d ON d.submission_id = COALESCE(r.submission_id,r.id)
    WHERE r.id = ? ORDER BY d.id`, review.review_id)
  return { ...review, credential_documents: documents }
}

export function workspace(db: Database, user: User): Workspace {
  const { id, role } = user
  const notices = db.all<Notice>('SELECT id,title,body,destination,read_at,created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100', id)
  if (role === 'admin') return adminWorkspace(db, appointmentsOf(db, user), notices)
  const contacts = contactsOf(db, user)
  const complaints = db.all<Complaint>('SELECT id,category,summary,status,response,created_at FROM complaints WHERE user_id = ? ORDER BY id DESC', id)
  if (role === 'patient') {
    const data: PatientWorkspace = { role, profile: patientProfile(db, id), assignments: assignmentsOf(db, 'patient_id', id),
      contacts, notices, appointments: appointmentsOf(db, user), complaints, ...timeline(db, id) }
    return data
  }
  const review = db.get<Omit<DoctorProfile,'credential_documents'>>(`SELECT d.*,v.status,v.note review_note,
    v.id review_id,v.confirmation_reference FROM doctor_profiles d
    JOIN credential_reviews v ON v.id = (SELECT id FROM credential_reviews WHERE doctor_id = d.user_id ORDER BY id DESC LIMIT 1)
    WHERE d.user_id = ?`, id)!
  const verified = review.status === 'verified'
  const data: DoctorWorkspace = { role, profile: withCredentialDocuments(db, review), contacts, notices, complaints,
    assignments: verified ? assignmentsOf(db, 'doctor_id', id) : [],
    appointments: verified ? appointmentsOf(db, user) : [],
    slots: verified ? slotsOf(db, id, true) : [] }
  return data
}

function adminWorkspace(db: Database, appointments: Appointment[], notices: Notice[]): AdminWorkspace {
  const accounts = db.all<Account>(`SELECT u.id,u.name,u.email,u.role,u.demo,u.active,u.created_at,${latestReview} status FROM users u ORDER BY u.id DESC`)
  const credentials = db.all<Omit<Credential,'credential_documents'>>(`SELECT u.id,u.name,u.email,u.active,d.county,
    d.specialty,d.registration,d.qualifications,d.hospital,v.status,v.note,v.id review_id,v.confirmation_reference
    FROM doctor_profiles d JOIN users u ON u.id = d.user_id JOIN credential_reviews v ON
    v.id = (SELECT id FROM credential_reviews WHERE doctor_id = d.user_id ORDER BY id DESC LIMIT 1)
    ORDER BY (v.status = 'pending') DESC, v.id DESC`).map(review => withCredentialDocuments(db, review))
  const complaints = db.all<Complaint>(`SELECT c.id,c.category,c.summary,c.status,c.response,c.created_at,u.name
    FROM complaints c JOIN users u ON u.id = c.user_id ORDER BY c.id DESC`)
  const audit = db.all<Audit>(`SELECT a.id,u.name actor,a.action,a.entity,a.entity_id,a.created_at
    FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 200`)
  return { role: 'admin', appointments, notices, accounts, credentials, complaints, audit, settings: settingsOf(db), counts: {
    patients: accounts.filter(account => account.role === 'patient' && account.active).length,
    verified: credentials.filter(credential => credential.status === 'verified' && credential.active).length,
    pending: credentials.filter(credential => credential.status === 'pending').length,
    appointments: appointments.filter(appointment => ['pending','confirmed'].includes(appointment.status) && appointment.starts_at > Date.now()).length,
  } }
}
