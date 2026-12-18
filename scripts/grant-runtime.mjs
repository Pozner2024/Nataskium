import { Client } from 'pg'

// Доступ выдаётся после успешных миграций, без DDL и записи в историю Prisma.
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const db = new Client({ connectionString: process.env.DATABASE_URL })
try {
  await db.connect()
  await db.query(`
    BEGIN;
    GRANT USAGE ON SCHEMA public TO nataskium_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nataskium_app;
    REVOKE ALL ON TABLE public._prisma_migrations FROM nataskium_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO nataskium_app;
    COMMIT;
  `)
} catch {
  console.error('Cannot configure permissions for the runtime role.')
  process.exitCode = 1
} finally {
  await db.end()
}
