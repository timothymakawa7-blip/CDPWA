import { Router } from 'express'
import { z } from 'zod'
import type { Database } from '../database.ts'
import { canCareFor } from '../access.ts'
import { gate, idOf, line, requireThat, userOf } from '../http.ts'
import { audit, notice } from '../events.ts'

export function communicationsRoutes(db: Database) {
  const router = Router()
  router.get('/messages/:contact', gate('patient','doctor'), (req, res) => {
    const user = userOf(req)
    const other = idOf(req.params.contact)
    const patient = user.role === 'patient' ? user.id : other
    const doctor = user.role === 'doctor' ? user.id : other
    requireThat(canCareFor(db, patient, doctor), 403, 'Messages are available for your current care team.')
    res.json(db.all(`SELECT * FROM (SELECT id,sender_id,recipient_id,body,created_at FROM messages
      WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?) ORDER BY id DESC LIMIT 150)
      ORDER BY id`, user.id, other, other, user.id))
  })
  router.post('/messages/:contact', gate('patient','doctor'), (req, res) => {
    const user = userOf(req)
    const other = idOf(req.params.contact)
    const { body } = z.object({ body: line(2500) }).parse(req.body)
    const patient = user.role === 'patient' ? user.id : other
    const doctor = user.role === 'doctor' ? user.id : other
    const id = db.transaction(() => {
      requireThat(canCareFor(db, patient, doctor), 403, 'Messages are available for your current care team.')
      const { id } = db.run('INSERT INTO messages (sender_id,recipient_id,body) VALUES (?,?,?)', user.id, other, body)
      notice(db, other, 'New secure message', 'Open Messages to read your conversation.', 'messages', true)
      audit(db, user.id, 'message.sent', 'message', id)
      return id
    })
    res.status(201).json({ id })
  })
  router.patch('/notifications/:id', gate('patient','doctor','admin'), (req, res) => {
    const user = userOf(req).id
    if (req.params.id === 'all') {
      db.run('UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE user_id = ? AND read_at IS NULL', user)
    } else {
      const id = idOf(req.params.id)
      requireThat(db.run('UPDATE notifications SET read_at = COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id = ? AND user_id = ?', id, user).changes, 404, 'Notification not found.')
    }
    res.status(204).end()
  })
  router.post('/complaints', gate('patient','doctor'), (req, res) => {
    const user = userOf(req).id
    const { category, summary } = z.object({ category: z.enum(['Access','Appointments','Privacy','Other']), summary: line(1000) }).parse(req.body)
    const id = db.transaction(() => {
      const { id } = db.run('INSERT INTO complaints (user_id,category,summary) VALUES (?,?,?)', user, category, summary)
      audit(db, user, 'complaint.submitted', 'complaint', id)
      return id
    })
    res.status(201).json({ id })
  })
  return router
}
