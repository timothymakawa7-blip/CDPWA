import { Database, defaultDatabasePath } from './database.ts'
import { seedDemo } from './seed.ts'

const command = process.argv[2]
if (!['init','seed','reset'].includes(command ?? '')) throw new Error('Use init, seed, or reset.')
if (command === 'reset' && !process.argv.includes('--yes')) {
  console.error('Reset permanently replaces the contents of the demo database. Stop the server, then use npm run reset-demo-data -- --yes.')
  process.exit(1)
}
const db = new Database()
try {
  if (command === 'init') console.log('Database initialized at ' + defaultDatabasePath())
  else console.log(await seedDemo(db, command === 'reset') ? 'Fictional demo data is ready.' : 'Demo data is already seeded.')
} finally { db.close() }
