import type { Database } from './database.ts'

export function audit(db: Database, actor: number | null, action: string, entity: string, id: number | null = null) {
  db.run('INSERT INTO audit_events (actor_id,action,entity,entity_id) VALUES (?,?,?,?)', actor, action, entity, id)
}

export function notice(db: Database, user: number, title: string, body: string, destination: string, optionalNotice = false) {
  if (optionalNotice && db.get<{ communications: string }>(
    'SELECT communications FROM patient_profiles WHERE user_id = ?', user,
  )?.communications === 'in_app_only_essential') return
  db.run('INSERT INTO notifications (user_id,title,body,destination) VALUES (?,?,?,?)', user, title, body, destination)
}
