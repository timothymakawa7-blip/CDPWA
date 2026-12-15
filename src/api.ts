import { useEffect, useState } from 'react'

let viewer: number | undefined
export function setViewer(id?: number) { viewer = id }
function viewerHeaders(path: string): Record<string, string> {
  return viewer && !['/workspace','/auth/session','/auth/login','/auth/register'].includes(path) ? { 'X-Tiba-Viewer': String(viewer) } : {}
}

export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
export async function api<T = void>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const multipart = body instanceof FormData
  const response = await fetch('/api' + path, {
    method,
    headers: { ...viewerHeaders(path), ...(body === undefined || multipart ? {} : { 'Content-Type': 'application/json' }) },
    body: multipart ? body : JSON.stringify(body),
  })
  return responseValue<T>(response)
}
export async function upload(file: File) {
  const filename = file.name.toLowerCase()
  const mime = file.type || (filename.endsWith('.pdf') ? 'application/pdf' : filename.endsWith('.png') ? 'image/png' : 'image/jpeg')
  const response = await fetch('/api/records', { method: 'POST', headers: { ...viewerHeaders('/records'), 'Content-Type': mime, 'X-File-Name': encodeURIComponent(file.name) }, body: file })
  return responseValue(response)
}
async function responseValue<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new RequestError(response.status, data?.error || 'The portal could not complete this request.')
  return data as T
}
export function useResource<T>(path: string | null, revision = 0) {
  const [result, setResult] = useState<{ path: string | null; value?: T; error?: string }>({ path })
  useEffect(() => {
    if (!path) return
    let live = true
    api<T>(path).then(value => { if (live) setResult({ path, value }) }).catch(error => {
      if (live) setResult({ path, error: error instanceof Error ? error.message : 'The portal could not load this information.' })
    })
    return () => { live = false }
  }, [path, revision])
  return result.path === path ? result : { path }
}
export type Action = (work: () => Promise<unknown>, success: string) => Promise<boolean>
