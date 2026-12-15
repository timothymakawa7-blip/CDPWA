import express from 'express'
import type { ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { ZodError } from 'zod'
import type { Database } from './database.ts'
import { authRoutes, limit, sessionMiddleware } from './auth.ts'
import { credentialRoutes } from './credentials.ts'
import { gate, HttpError, requireThat, userOf } from './http.ts'
import { workspace } from './queries.ts'
import { careRoutes } from './routes/care.ts'
import { appointmentRoutes } from './routes/appointments.ts'
import { documentRoutes } from './routes/documents.ts'
import { communicationsRoutes } from './routes/communications.ts'
import { adminRoutes } from './routes/admin.ts'

export function createApp(db: Database, options: { dev?: boolean; secure?: boolean; sessionHours?: number } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet({
    strictTransportSecurity: options.secure ? undefined : false,
    contentSecurityPolicy: options.dev ? false : { directives: { upgradeInsecureRequests: null, connectSrc: ["'self'"] } },
  }))
  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['POST','PUT','PATCH','DELETE'].includes(req.method)) {
      const origin = req.get('origin')
      const expected = (options.secure ? 'https' : req.protocol) + '://' + req.get('host')
      requireThat((!origin || origin === expected) && req.get('sec-fetch-site') !== 'cross-site', 403, 'This request must come from the portal.')
      const acceptsFiles = (req.method === 'POST' && req.path === '/auth/register') ||
        (req.method === 'PATCH' && req.path === '/profile')
      if (Number(req.get('content-length') || 0) > 0 && req.path !== '/records' && !(acceptsFiles && req.is('multipart/form-data')))
        requireThat(req.is('application/json'), 415, 'This request requires JSON.')
    }
    next()
  })
  api.use(limit(650, 60_000), express.json({ limit: '48kb' }), sessionMiddleware(db))
  api.get('/health', (_req, res) => res.json({ ok: true }))
  api.use('/auth', authRoutes(db, !!options.secure, options.sessionHours ?? 8))
  api.get('/workspace', gate('patient','doctor','admin'), (req, res) => {
    const user = userOf(req)
    res.json({ ...workspace(db, user), viewer: user.id })
  })
  api.use(careRoutes(db), appointmentRoutes(db), documentRoutes(db), credentialRoutes(db), communicationsRoutes(db))
  api.use('/admin', adminRoutes(db))
  api.use((_req, res) => res.status(404).json({ error: 'This endpoint does not exist.' }))
  const errors: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message })
    if (error instanceof ZodError) {
      const issue = error.issues[0]
      const field = issue?.path.join(' ')
      return res.status(400).json({ error: (field ? field + ' · ' : '') + (issue?.message || 'Check your input and try again.') })
    }
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The request exceeds the allowed size.' })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is invalid.' })
    if (error.type === 'encoding.unsupported') return res.status(415).json({ error: 'Compressed uploads are unsupported.' })
    console.error('An internal API request failed.', error instanceof Error ? error.name : 'UnknownError')
    res.status(500).json({ error: 'Something went wrong. Try again shortly.' })
  }
  api.use(errors)
  app.use('/api', api)
  return app
}
