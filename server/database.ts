import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { SQLInputValue } from 'node:sqlite'

export const defaultDatabasePath = () => resolve(process.env.DB_PATH || 'data/tiba.sqlite')

export class Database {
  readonly connection: DatabaseSync

  constructor(path = defaultDatabasePath()) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.connection = new DatabaseSync(path)
    this.connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
    this.connection.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY) STRICT')
    const directory = new URL('./migrations/', import.meta.url)
    for (const name of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
      this.transaction(() => {
        if (this.get('SELECT name FROM schema_migrations WHERE name = ?', name)) return
        this.connection.exec(readFileSync(new URL(name, directory), 'utf8'))
        this.run('INSERT INTO schema_migrations VALUES (?)', name)
      })
    }
  }

  get<T>(sql: string, ...params: SQLInputValue[]) {
    return this.connection.prepare(sql).get(...params) as T | undefined
  }

  all<T>(sql: string, ...params: SQLInputValue[]) {
    return this.connection.prepare(sql).all(...params) as T[]
  }

  run(sql: string, ...params: SQLInputValue[]) {
    const result = this.connection.prepare(sql).run(...params)
    return { id: Number(result.lastInsertRowid), changes: Number(result.changes) }
  }

  transaction<T>(work: () => T): T {
    this.connection.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.connection.exec('COMMIT')
      return result
    } catch (error) {
      this.connection.exec('ROLLBACK')
      throw error
    }
  }

  close() { this.connection.close() }
}
