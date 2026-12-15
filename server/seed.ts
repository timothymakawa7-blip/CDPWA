import type { Database } from './database.ts'
import { hashPassword } from './password.ts'
import { audit, notice } from './events.ts'
import { submitCredentials } from './credentials.ts'
import { checkedDocument } from './documents.ts'
import { demoAccounts } from '../shared/demo.ts'

const clinicians = [
  [demoAccounts.doctor.email, 'Dr. Amani Ndule', 'Nairobi', 'Medical oncology', 'Mwangaza Grove Hospital', 'FIC-ONC-0051', 'MBChB, MMed, fictional oncology fellowship', 'Supports adults with solid tumours and coordinates multidisciplinary follow-up in this demonstration.', 'both', 4.9, 24, 'verified'],
  ['nyambura@tiba.example', 'Dr. Tunu Nyambura', 'Nyeri', 'Radiation oncology', 'Nyota Ridge Medical Centre', 'FIC-ONC-0052', 'MBChB, MMed, fictional radiation oncology fellowship', 'Demonstrates specialist referral and follow-up planning in Central Kenya.', 'both', 4.8, 16, 'verified'],
  ['bara@tiba.example', 'Dr. Kito Bara', 'Mombasa', 'Surgical oncology', 'Bahari Acacia Hospital', 'FIC-ONC-0053', 'MBChB, MMed, fictional surgical oncology fellowship', 'Demonstrates in-person surgical oncology coordination on the Coast.', 'physical', 4.7, 11, 'verified'],
  [demoAccounts.pending.email, 'Dr. Sifa Rabala', 'Kisumu', 'Haematology', 'Nam Lolwe Grove Clinic', 'FIC-ONC-0054', 'MBChB, fictional haematology training', 'Sample professional account awaiting administrator review.', 'online', null, 0, 'pending'],
] as const

const resetTables = ['complaints','notifications','messages','treatment_events','symptom_entries','referrals','prescriptions',
  'consultations','appointments','availability','medical_records','consent_records','assignments','sessions','credential_documents','credential_reviews',
  'doctor_profiles','patient_profiles','audit_events','users']

function dateAt(offset: number, hours = 10, minutes = 0) {
  const now = new Date(Date.now() + 3 * 60 * 60_000)
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset, hours - 3, minutes)
}
const dateOnly = (offset: number) => new Date(dateAt(offset)).toISOString().slice(0,10)

export function samplePdf(registration?: string) {
  const description = registration ? 'Fictional oncology credential for ' + registration : 'Sample oncology intake note for the demonstration workspace.'
  const stream = 'BT /F1 18 Tf 50 750 Td (Tiba Oncology | Fictional demo document) Tj 0 -32 Td /F1 11 Tf (' + description + ') Tj 0 -18 Td (Contains fictional information for workflow testing.) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body,i) => {
    const offset = pdf.length
    pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n'
    return offset
  })
  const xref = pdf.length
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(offset => String(offset).padStart(10,'0') + ' 00000 n \n').join('')
  return Buffer.from(pdf + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
}

export async function seedDemo(db: Database, reset = false) {
  const [defaultHash, patientHash, doctorHash] = await Promise.all(
    [demoAccounts.admin, demoAccounts.patient, demoAccounts.doctor].map(account => hashPassword(account.password)),
  )
  return db.transaction(() => {
    const marker = db.get("SELECT key FROM settings WHERE key = 'demo_seeded'")
    if (!reset && marker) return false
    if (!marker && db.get('SELECT id FROM users LIMIT 1')) throw new Error('This database already contains accounts and is outside demo reset scope.')
    if (reset) for (const table of resetTables) db.run('DELETE FROM ' + table)
    db.run("UPDATE settings SET value = 'true' WHERE key = 'registration_open'")
    db.run("UPDATE settings SET value = 'Fictional demonstration data' WHERE key = 'demo_label'")
    db.run("INSERT OR IGNORE INTO settings VALUES ('demo_seeded','true')")
    const account = (email: string, name: string, role: string, passwordHash = defaultHash) =>
      db.run('INSERT INTO users (email,name,password_hash,role,demo) VALUES (?,?,?,?,1)', email,name,passwordHash,role).id
    const admin = account(demoAccounts.admin.email, 'Zuri Nare', 'admin')
    const patient = account(demoAccounts.patient.email, 'Miriam Masambu', 'patient', patientHash)
    const secondPatient = account('baraka@tiba.example', 'Baraka Temba', 'patient')
    db.run("INSERT INTO patient_profiles (user_id,county,cancer_type,background,privacy_at) VALUES (?,'Nairobi','Breast','Fictional follow-up history for demonstration.',CURRENT_TIMESTAMP)", patient)
    db.run("INSERT INTO patient_profiles (user_id,county,cancer_type,privacy_at) VALUES (?,'Kisumu','Not sure',CURRENT_TIMESTAMP)", secondPatient)
    const doctors = clinicians.map(([email,name,county,specialty,hospital,registration,qualifications,bio,method,rating,count,status]) => {
      const doctor = account(email, name, 'doctor', email === demoAccounts.doctor.email ? doctorHash : defaultHash)
      db.run('INSERT INTO doctor_profiles VALUES (?,?,?,?,?,?,?,?,?,?)', doctor,county,specialty,hospital,registration,qualifications,bio,method,rating,count)
      const credential = checkedDocument('Fictional credential.pdf', 'application/pdf', samplePdf(registration))
      const submission = submitCredentials(db, doctor, [credential])
      if (status === 'verified') {
        db.run(`INSERT INTO credential_reviews (doctor_id,status,note,reviewed_by,submission_id,confirmation_reference)
          VALUES (?,'verified','Verified for this fictional demo.',?,?,?)`, doctor, admin, submission, 'SIMULATED-' + registration)
      }
      const slot = (day: number, hour: number, mode: string) => db.run(
        'INSERT INTO availability (doctor_id,method,starts_at,ends_at) VALUES (?,?,?,?)',
        doctor, mode, dateAt(day,hour), dateAt(day,hour,30),
      ).id
      const past = slot(-6, 10, method === 'physical' ? 'physical' : 'online')
      const next = slot(2, 10, method === 'physical' ? 'physical' : 'online')
      slot(3, 11, method === 'online' ? 'online' : 'physical')
      slot(5, 14, method === 'physical' ? 'physical' : 'online')
      slot(9, 9, method === 'online' ? 'online' : 'physical')
      return { doctor, past, next }
    })
    const [primary, alternate] = doctors
    const active = db.run("INSERT INTO assignments (patient_id,doctor_id,status) VALUES (?,?,'active')", patient,primary.doctor).id
    db.run("INSERT INTO assignments (patient_id,doctor_id,status) VALUES (?,?,'pending')", secondPatient,primary.doctor)
    db.run('INSERT INTO consent_records (patient_id,doctor_id,granted) VALUES (?,?,1)', patient,primary.doctor)
    db.run("INSERT INTO appointments (patient_id,doctor_id,slot_id,proposed_by,status) VALUES (?,?,?,?,'confirmed')", patient,primary.doctor,primary.next,patient)
    db.run("INSERT INTO appointments (patient_id,doctor_id,slot_id,proposed_by,status) VALUES (?,?,?,?,'completed')", patient,primary.doctor,primary.past,patient)
    db.run("INSERT INTO medical_records (patient_id,name,mime,bytes) VALUES (?,'Oncology intake summary.pdf','application/pdf',?)", patient,samplePdf())
    db.run("INSERT INTO medical_records (patient_id,name,mime,bytes) VALUES (?,'Fictional imaging summary.pdf','application/pdf',?)", patient,samplePdf())
    db.run("INSERT INTO consultations (patient_id,doctor_id,summary,follow_up) VALUES (?,?,'Reviewed sample history and answered questions about the demonstration care pathway.','Bring your fictional records to the next demo appointment.')", patient,primary.doctor)
    db.run("INSERT INTO prescriptions (patient_id,doctor_id,item,instructions) VALUES (?,?,'Sample item A','Demonstration entry. Review the sample notes with your care team during the next simulated visit.')", patient,primary.doctor)
    db.run("INSERT INTO referrals (patient_id,doctor_id,target_id,reason) VALUES (?,?,?,'Sample specialist introduction and a review of your fictional records.')", patient,primary.doctor,alternate.doctor)
    db.run("INSERT INTO symptom_entries (patient_id,description,severity,occurred_on) VALUES (?,'Example diary entry about tiredness after a busy day.',3,?)", patient,dateOnly(-1))
    db.run("INSERT INTO treatment_events (patient_id,title,occurs_on,notes) VALUES (?,'Care plan review',?,'Sample follow-up with your primary team.')", patient,dateOnly(7))
    db.run("INSERT INTO messages (sender_id,recipient_id,body) VALUES (?,?,'Welcome, Miriam. You can use this space to ask questions about the sample care pathway.')", primary.doctor,patient)
    db.run("INSERT INTO complaints (user_id,category,summary) VALUES (?,'Access','Demo support request about locating the appointment calendar.')", patient)
    notice(db, patient, 'New secure message', 'Your oncology team sent you a message.', 'messages')
    notice(db, patient, 'Appointment confirmed', 'Your online consultation has been scheduled.', 'appointments')
    notice(db, patient, 'Specialist referral available', 'Review your referral in your treatment plan.', 'care/referrals')
    notice(db, primary.doctor, 'New patient request', 'A patient has requested you as their primary oncologist.', 'patients')
    audit(db, admin, 'demo.seeded', 'settings')
    audit(db, primary.doctor, 'assignment.active', 'assignment', active)
    return true
  })
}
