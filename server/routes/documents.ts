import { Router, raw } from 'express'
import type { Database } from '../database.ts'
import { requireChart } from '../access.ts'
import { checkedDocument, storeDocuments } from '../documents.ts'
import { gate, idOf, requireThat, userOf } from '../http.ts'
import { audit } from '../events.ts'
import { documentTypes, maxDocumentBytes } from '../../shared/catalog.ts'

export function documentRoutes(db: Database) {
  const router = Router()
  router.post('/records', gate('patient'), raw({ type: documentTypes, limit: maxDocumentBytes, inflate: false }), (req, res) => {
    const patient = userOf(req).id
    const mime = req.headers['content-type']?.split(';')[0] ?? ''
    requireThat(documentTypes.includes(mime) && Buffer.isBuffer(req.body), 415, 'Use a PDF, JPEG, or PNG document.')
    let name: string
    try { name = decodeURIComponent(req.get('X-File-Name') ?? '') }
    catch { return res.status(400).json({ error: 'The filename could not be read.' }) }
    const document = checkedDocument(name, mime, req.body)
    const [id] = db.transaction(() => storeDocuments(db, patient, [document]))
    res.status(201).json({ id })
  })
  router.get('/records/:id', gate('patient','doctor'), (req, res) => {
    const user = userOf(req)
    const id = idOf(req.params.id)
    const metadata = db.get<{ patient_id: number; name: string }>('SELECT patient_id,name FROM medical_records WHERE id = ?', id)
    requireThat(metadata, 404, 'Document not found.')
    requireChart(db, user, metadata.patient_id)
    const document = db.get<{ bytes: Uint8Array }>('SELECT bytes FROM medical_records WHERE id = ?', id)!
    audit(db, user.id, 'record.downloaded', 'medical_record', id)
    res.attachment(metadata.name).type('application/octet-stream').send(Buffer.from(document.bytes))
  })
  router.delete('/records/:id', gate('patient'), (req, res) => {
    const patient = userOf(req).id
    const id = idOf(req.params.id)
    db.transaction(() => {
      requireThat(db.run('DELETE FROM medical_records WHERE id = ? AND patient_id = ?', id, patient).changes, 404, 'Document not found.')
      audit(db, patient, 'record.deleted', 'medical_record', id)
    })
    res.status(204).end()
  })
  return router
}
