import { documentTypes, maxDocumentBytes, maxRegistrationDocumentBytes, maxRegistrationDocuments } from '../shared/catalog.ts'
import { Upload } from './icons.tsx'
import { ErrorLine } from './ui.tsx'

export function attachmentProblem(files: File[]) {
  if (files.length > maxRegistrationDocuments) return 'Choose up to ' + maxRegistrationDocuments + ' files.'
  for (const file of files) {
    if (!file.size) return file.name + ' is empty. Remove it and choose another file.'
    if (file.size > maxDocumentBytes) return file.name + ' exceeds the 8 MB file limit.'
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || (file.type && file.type !== 'application/octet-stream' && !documentTypes.includes(file.type))) {
      return file.name + ' must be a PDF, JPEG, or PNG.'
    }
  }
  if (files.reduce((total, file) => total + file.size, 0) > maxRegistrationDocumentBytes) return 'Remove a file to bring the total to 16 MB or less.'
  return ''
}

export function profileBody(form: FormData, files: File[], extra: object) {
  form.delete('documents')
  const profile = { ...Object.fromEntries(form), ...extra }
  if (!files.length) return profile
  const body = new FormData()
  body.set('profile', JSON.stringify(profile))
  for (const file of files) body.append('documents', file)
  return body
}

export function ProfileFiles({ label, hint, required, busy, files, onChange, error }: {
  label: string; hint: string; required: boolean; busy: boolean; files: File[]; onChange: (files: File[]) => void; error: string
}) {
  return <div className="field registration-files">
    <label htmlFor="registration-files">{label}{required && ' (required)'}</label>
    <small id="registration-file-hint">{hint} Choose up to {maxRegistrationDocuments} PDFs or photos (JPEG or PNG). Up to 8 MB each and 16 MB total.</small>
    <span className="file-picker button secondary"><Upload size={16}/> Choose files
      <input id="registration-files" name="documents" type="file" multiple disabled={busy} required={required && !files.length}
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-describedby="registration-file-hint"
        onChange={event => {
          onChange([...files, ...Array.from(event.currentTarget.files ?? [])])
          event.currentTarget.value = ''
        }}/>
    </span>
    {files.length > 0 && <ul aria-label="Selected files">{files.map((file, index) => <li key={index}>
      <span>{file.name}</span>
      <button type="button" className="text-button" disabled={busy} aria-label={'Remove ' + file.name}
        onClick={() => onChange(files.filter((_, position) => position !== index))}>Remove</button>
    </li>)}</ul>}
    {error && <ErrorLine text={error}/>}
  </div>
}
