import { extname } from 'node:path'
import { documentTypes, maxDocumentBytes } from '../shared/catalog.ts'
import type { Database } from './database.ts'
import { audit } from './events.ts'
import { requireThat } from './http.ts'

function supported(extension: string, mime: string, bytes: Buffer) {
  if (mime === 'application/pdf') return extension === '.pdf' && /^%PDF-[12]\.\d/.test(bytes.subarray(0, 8).toString()) && /%%EOF\s*$/.test(bytes.subarray(-1024).toString())
  if (mime === 'image/png') return extension === '.png' && bytes.length >= 45 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
    bytes.readUInt32BE(8) === 13 && bytes.subarray(12, 16).toString() === 'IHDR' && bytes.readUInt32BE(16) > 0 &&
    bytes.readUInt32BE(20) > 0 && bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082'
  return ['.jpeg','.jpg'].includes(extension) && bytes.length >= 20 && bytes.subarray(0, 3).toString('hex') === 'ffd8ff' &&
    bytes.subarray(-2).toString('hex') === 'ffd9'
}

const mimeByExtension: Record<string, string> = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
}

export function checkedDocument(filename: string, type: string, bytes: Buffer) {
  const name = filename.normalize('NFC')
  requireThat(name.length > 0 && name.length <= 130 && !/[\\/\u0000-\u001f\u007f]/.test(name), 400, 'Choose a valid filename.')
  requireThat(bytes.length <= maxDocumentBytes, 413, 'Each document must be 8 MB or smaller.')
  const extension = extname(name).toLowerCase()
  const mime = (!type || type === 'application/octet-stream') ? mimeByExtension[extension] : type
  requireThat(documentTypes.includes(mime), 415, 'Use a PDF, JPEG, or PNG document.')
  requireThat(supported(extension, mime, bytes), 415, name + ' does not match a supported file format.')
  return { name, mime, bytes }
}

// The caller's transaction covers the storage limit, records and audit entries.
export function storeDocuments(db: Database, patient: number, documents: ReturnType<typeof checkedDocument>[]) {
  if (!documents.length) return []
  const total = db.get<{ size: number }>('SELECT COALESCE(SUM(length(bytes)),0) size FROM medical_records WHERE patient_id = ?', patient)!
  const incoming = documents.reduce((size, document) => size + document.bytes.length, 0)
  requireThat(total.size + incoming <= maxDocumentBytes * 8, 413, 'Your demo document storage is full.')
  return documents.map(({ name, mime, bytes }) => {
    const { id } = db.run('INSERT INTO medical_records (patient_id,name,mime,bytes) VALUES (?,?,?,?)', patient, name, mime, bytes)
    audit(db, patient, 'record.uploaded', 'medical_record', id)
    return id
  })
}
