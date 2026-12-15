import type { Request, RequestHandler } from 'express'
import { z } from 'zod'
import type { Database } from './database.ts'
import type { Role, User } from '../shared/types.ts'
import { counties, cancerTypes, sexOptions, specialties } from '../shared/catalog.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
export function requireThat(condition: unknown, status: number, message: string): asserts condition {
  if (!condition) throw new HttpError(status, message)
}

declare global {
  namespace Express {
    interface Request { user?: User; tokenHash?: string }
  }
}

export const userOf = (req: Request) => {
  requireThat(req.user, 401, 'Please sign in to continue.')
  return req.user
}
export const gate = (...roles: Role[]): RequestHandler => (req, _res, next) => {
  const user = userOf(req)
  requireThat(roles.includes(user.role), 403, 'You do not have access to this area.')
  next()
}
export const idOf = (value: unknown) => {
  const id = Number(value)
  requireThat(Number.isSafeInteger(id) && id > 0, 400, 'Invalid record identifier.')
  return id
}
export const line = (max: number) => z.string().trim().min(1, 'This field is required.').max(max)
export const optional = (max: number) => z.string().trim().max(max).default('')
export const recordId = z.number().int().positive()
export const county = z.enum(counties)
export const day = z.iso.date()
export const patientFields = {
  county,
  sex: z.enum(sexOptions, 'Select your sex.'),
  cancerType: z.enum(cancerTypes),
  customCancerType: optional(120),
  background: optional(2500),
  communications: z.enum(['in_app','in_app_only_essential']).default('in_app'),
}
export function patientCancerType(data: { cancerType: string; customCancerType: string }) {
  if (data.cancerType !== 'Other') return data.cancerType
  requireThat(data.customCancerType, 400, 'Enter the name of your cancer type.')
  return data.customCancerType
}
export const doctorFields = {
  county,
  specialty: z.enum(specialties),
  hospital: line(120),
  registration: line(80),
  qualifications: line(400),
  bio: optional(1200),
  method: z.enum(['online','physical','both']),
}
export const identityFields = {
  name: line(100).min(2),
  email: z.email().max(160).transform(value => value.toLowerCase()),
  password: z.string().min(10, 'Use at least 10 characters.').max(128),
}

export const settingsOf = (db: Database) => ({
  registrationOpen: db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'registration_open'")?.value === 'true',
  demoLabel: db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'demo_label'")?.value || 'Fictional demonstration data',
})

export const sessionSettings = (db: Database) => ({
  ...settingsOf(db),
  demoEnabled: !!db.get("SELECT key FROM settings WHERE key = 'demo_seeded'"),
})
