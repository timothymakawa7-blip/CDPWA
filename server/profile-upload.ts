import { raw } from 'express'
import type { Request } from 'express'
import type { ZodType } from 'zod'
import { maxDocumentBytes, maxRegistrationDocumentBytes, maxRegistrationDocuments } from '../shared/catalog.ts'
import { checkedDocument } from './documents.ts'
import { HttpError, requireThat } from './http.ts'

export const profileUpload = raw({ type: 'multipart/form-data', limit: maxRegistrationDocumentBytes + 128 * 1024, inflate: false })

export async function readProfile<T>(req: Request, schema: ZodType<T>) {
  const documents: ReturnType<typeof checkedDocument>[] = []
  if (!req.is('multipart/form-data')) return { data: schema.parse(req.body), documents }

  let form: FormData
  try {
    form = await new Response(req.body, { headers: { 'Content-Type': req.get('Content-Type')! } }).formData()
  } catch {
    throw new HttpError(400, 'The upload form could not be read.')
  }
  const profiles = form.getAll('profile')
  const profile = profiles[0]
  requireThat(profiles.length === 1 && typeof profile === 'string', 400, 'Include one profile.')
  requireThat(Buffer.byteLength(profile) <= 48 * 1024, 413, 'The profile is too large.')
  let fields: unknown
  try { fields = JSON.parse(profile) }
  catch { throw new HttpError(400, 'The profile could not be read.') }
  const data = schema.parse(fields)
  requireThat(form.getAll('documents').length <= maxRegistrationDocuments, 400, 'Choose up to ' + maxRegistrationDocuments + ' documents.')
  let total = 0
  for (const [key, file] of form) {
    if (key === 'profile') continue
    requireThat(key === 'documents' && typeof file !== 'string', 400, 'Attach files in the documents field.')
    requireThat(file.size <= maxDocumentBytes, 413, 'Each document must be 8 MB or smaller.')
    total += file.size
    requireThat(total <= maxRegistrationDocumentBytes, 413, 'Attachments must total 16 MB or less.')
    documents.push(checkedDocument(file.name, file.type, Buffer.from(await file.arrayBuffer())))
  }
  return { data, documents }
}
