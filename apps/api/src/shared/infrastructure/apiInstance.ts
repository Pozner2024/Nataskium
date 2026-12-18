import { Client } from 'pg'

const LOCK_TIMEOUT_MS = 5000

// Сессионная блокировка требует отдельного соединения до полной остановки API.
export async function acquireApiInstance(databaseUrl: string): Promise<() => Promise<void>> {
  const db = new Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: LOCK_TIMEOUT_MS,
    statement_timeout: LOCK_TIMEOUT_MS,
    keepAlive: true,
  })
  let holding = false
  function onDisconnect() {
    if (!holding) return
    console.error('API instance lock connection lost')
    process.exit(1)
  }
  db.on('error', onDisconnect)
  db.on('end', onDisconnect)
  try {
    await db.connect()
    const result = await db.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_lock(hashtextextended('nataskium:api', 0)) AS acquired",
    )
    holding = result.rows[0]?.acquired === true
  } catch {
    await db.end()
    throw new Error('Cannot acquire API instance lock')
  }
  if (!holding) {
    await db.end()
    throw new Error('Another API instance is already running')
  }
  return async () => {
    if (!holding) return
    holding = false
    await db.end()
  }
}

export async function acquireApiInstanceFromEnv(): Promise<() => Promise<void>> {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('DATABASE_URL is required')
  return acquireApiInstance(databaseUrl)
}
