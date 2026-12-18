import { Client } from 'pg'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const db = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5000, keepAlive: true })
await db.connect()
const { rows } = await db.query(
  "SELECT pg_try_advisory_lock(hashtextextended('nataskium:api', 0)) AS acquired",
)
if (rows[0]?.acquired !== true) {
  await db.end()
  throw new Error('Another API instance is already running')
}

let closing = false
async function release(signal) {
  if (closing) return
  closing = true
  try {
    await db.end()
  } finally {
    process.kill(process.pid, signal)
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { void release(signal) })
}
db.on('error', () => process.exit(1))
db.on('end', () => process.exit(1))
