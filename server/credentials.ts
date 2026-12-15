import { Router } from 'express'
import type { Database } from './database.ts'
import type { checkedDocument } from './documents.ts'
import { audit, notice } from './events.ts'
import { gate, idOf, requireThat, userOf } from './http.ts'

// The initial pending review owns the files. Later decisions point to that submission.
export function hasCredentialDocuments(db: Database, reviewId: number) {
  return !!db.get(`SELECT d.id FROM credential_reviews r
    JOIN credential_documents d ON d.submission_id = COALESCE(r.submission_id,r.id)
    WHERE r.id = ? LIMIT 1`, reviewId)
}

// The caller saves the professional details and the supporting files in one transaction.
export function submitCredentials(db: Database, doctor: number, documents: ReturnType<typeof checkedDocument>[]) {
  const prior = db.get<{ status: string }>(
    'SELECT status FROM credential_reviews WHERE doctor_id = ? ORDER BY id DESC LIMIT 1', doctor)
  requireThat(prior?.status !== 'suspended', 403, 'Contact an administrator before resubmitting suspended credentials.')
  requireThat(documents.length, 400, 'Upload at least one professional credential.')
  const { id } = db.run("INSERT INTO credential_reviews (doctor_id,status) VALUES (?,'pending')", doctor)
  for (const { name, mime, bytes } of documents) {
    db.run('INSERT INTO credential_documents (submission_id,name,mime,bytes) VALUES (?,?,?,?)', id, name, mime, bytes)
  }
  audit(db, doctor, 'credential.submitted', 'credential_review', id)
  notice(db, doctor, 'Credentials submitted', 'Your files were received. Check Professional profile for the latest review status.', 'settings')
  return id
}

export function credentialRoutes(db: Database) {
  const router = Router()
  router.get('/credential-documents/:id', gate('doctor','admin'), (req, res) => {
    const user = userOf(req)
    const id = idOf(req.params.id)
    const document = db.get<{ doctor_id: number; name: string }>(`SELECT r.doctor_id,d.name
      FROM credential_documents d JOIN credential_reviews r ON r.id = d.submission_id WHERE d.id = ?`, id)
    requireThat(document, 404, 'Credential document not found.')
    requireThat(user.role === 'admin' || user.id === document.doctor_id, 403, 'This credential document is private.')
    const file = db.get<{ bytes: Uint8Array }>('SELECT bytes FROM credential_documents WHERE id = ?', id)!
    audit(db, user.id, 'credential.downloaded', 'credential_document', id)
    res.attachment(document.name).type('application/octet-stream').send(Buffer.from(file.bytes))
  })
  return router
}
