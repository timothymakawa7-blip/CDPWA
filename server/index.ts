import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp } from './app.ts'
import { Database } from './database.ts'

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 4173)
const sessionHours = Number(process.env.SESSION_HOURS || 8)
const dev = process.argv.includes('--dev')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.')
if (!Number.isFinite(sessionHours) || sessionHours < 1 || sessionHours > 24) throw new Error('SESSION_HOURS must be between 1 and 24.')
const dist = resolve('dist')
if (!dev && !existsSync(resolve(dist, 'index.html'))) throw new Error('Run npm run build before npm start.')
const db = new Database()
const app = createApp(db, { dev, secure: process.env.SECURE_COOKIES === 'true', sessionHours })
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true, hmr: false } })
  app.use(vite.middlewares)
} else {
  app.use(express.static(dist, { index: 'index.html', maxAge: '1h' }))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
}
const server = app.listen(port, host, () => {
  console.log('Tiba Oncology is running at http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port)
  if (host === '0.0.0.0') console.log('LAN mode is on. Use this computer’s Wi-Fi IPv4 address from another device.')
})
for (const signal of ['SIGINT','SIGTERM'] as const) process.on(signal, () => server.close(() => { db.close(); process.exit(0) }))
