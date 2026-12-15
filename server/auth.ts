import { randomBytes, createHash } from 'node:crypto'
import { Router } from 'express'
import type { RequestHandler } from 'express'
import { z } from 'zod'
import type { Database } from './database.ts'
import type { User } from '../shared/types.ts'
import { doctorFields, identityFields, patientCancerType, patientFields, requireThat, sessionSettings, settingsOf } from './http.ts'
import { storeDocuments } from './documents.ts'
import { profileUpload, readProfile } from './profile-upload.ts'
import { submitCredentials } from './credentials.ts'
import { audit } from './events.ts'
import { hashPassword, matchesPassword } from './password.ts'

const cookieName = 'tiba_session'
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')

export const sessionMiddleware = (db: Database): RequestHandler => (req, _res, next) => {
  const cookie = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(cookieName + '='))
  const token = cookie?.slice(cookieName.length + 1)
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const hash = tokenHash(token)
    req.user = db.get<User>(`
      SELECT u.id,u.email,u.name,u.role,u.demo FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`, hash, Date.now())
    if (req.user) req.tokenHash = hash
  }
  next()
}

export function limit(max: number, duration: number): RequestHandler {
  const entries = new Map<string,{ count: number; until: number }>()
  let sweepAt = 0
  return (req, res, next) => {
    const now = Date.now()
    if (now >= sweepAt) {
      for (const [key, value] of entries) if (value.until <= now) entries.delete(key)
      sweepAt = now + duration
    }
    const key = req.ip ?? 'local'
    let entry = entries.get(key)
    if (!entry || entry.until <= now) {
      entry = { count: 0, until: now + duration }
      entries.set(key, entry)
    }
    entry.count++
    if (entry.count > max) res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)))
    requireThat(entry.count <= max, 429, 'Too many requests. Please try again shortly.')
    next()
  }
}

const registration = z.discriminatedUnion('role', [
  z.object({ ...identityFields, ...patientFields, role: z.literal('patient'), privacy: z.literal(true, 'Please accept the demo privacy notice.') }),
  z.object({ ...identityFields, ...doctorFields, role: z.literal('doctor'), privacy: z.literal(true, 'Please accept the demo privacy notice.') }),
])

export function authRoutes(db: Database, cookieSecure: boolean, sessionHours: number) {
  const router = Router()
  const options = { httpOnly: true, sameSite: 'strict' as const, secure: cookieSecure, path: '/' }
  const lifespan = sessionHours * 60 * 60 * 1000
  function issue(user: number, old?: string) {
    const token = randomBytes(32).toString('hex')
    db.run('DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?', Date.now(), old ?? '')
    db.run('INSERT INTO sessions VALUES (?,?,?)', tokenHash(token), user, Date.now() + lifespan)
    return token
  }
  const authLimit = limit(25, 15 * 60_000)

  router.get('/session', (req, res) => res.json({ user: req.user ?? null, ...sessionSettings(db) }))
  router.post('/login', authLimit, async (req, res) => {
    const { email, password } = z.object({
      email: z.email({ pattern: z.regexes.html5Email }).max(160).toLowerCase(),
      password: z.string().min(1).max(128),
    }).parse(req.body)
    const row = db.get<User & { password_hash: string; active: number }>(
      'SELECT id,email,name,role,demo,password_hash,active FROM users WHERE email = ?', email)
    const passwordValid = await matchesPassword(password, row?.password_hash)
    requireThat(row?.active && passwordValid, 401, 'The email or password is incorrect, or the account is disabled.')
    const token = db.transaction(() => {
      requireThat(db.get('SELECT id FROM users WHERE id = ? AND active = 1', row.id), 401, 'This account is disabled.')
      audit(db, row.id, 'auth.login', 'user', row.id)
      return issue(row.id, req.tokenHash)
    })
    const { id, name, role, demo } = row
    res.cookie(cookieName, token, { ...options, maxAge: lifespan }).json({ user: { id, email, name, role, demo }, ...sessionSettings(db) })
  })
  router.post('/register', authLimit, profileUpload, async (req, res) => {
    requireThat(settingsOf(db).registrationOpen, 403, 'New registration is paused.')
    const { data, documents } = await readProfile(req, registration)
    const password = await hashPassword(data.password)
    const { id, token } = db.transaction(() => {
      requireThat(settingsOf(db).registrationOpen, 403, 'New registration is paused.')
      requireThat(!db.get('SELECT id FROM users WHERE email = ?', data.email), 409, 'An account already uses this email.')
      const { id } = db.run('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', data.name, data.email, password, data.role)
      if (data.role === 'patient') {
        db.run('INSERT INTO patient_profiles (user_id,county,sex,cancer_type,background,communications,privacy_at) VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP)',
          id, data.county, data.sex, patientCancerType(data), data.background, data.communications)
        storeDocuments(db, id, documents)
      } else {
        db.run('INSERT INTO doctor_profiles (user_id,county,specialty,hospital,registration,qualifications,bio,method) VALUES (?,?,?,?,?,?,?,?)',
          id, data.county, data.specialty, data.hospital, data.registration, data.qualifications, data.bio, data.method)
        submitCredentials(db, id, documents)
      }
      audit(db, id, 'auth.register', 'user', id)
      return { id, token: issue(id, req.tokenHash) }
    })
    res.cookie(cookieName, token, { ...options, maxAge: lifespan }).status(201).json({
      user: { id, email: data.email, name: data.name, role: data.role, demo: 0 }, ...sessionSettings(db),
    })
  })
  router.post('/logout', (req, res) => {
    if (req.tokenHash) db.transaction(() => {
      db.run('DELETE FROM sessions WHERE token_hash = ?', req.tokenHash ?? '')
      audit(db, req.user?.id ?? null, 'auth.logout', 'user', req.user?.id ?? null)
    })
    res.clearCookie(cookieName, options).status(204).end()
  })
  return router
}
