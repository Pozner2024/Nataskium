import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { cp, copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { imageUploadResponseSchema, playActivityResponseSchema, quizResponseSchema } from '@nataskium/shared/schemas'
import { Hono } from 'hono'
import sharp from 'sharp'
import { createApp, createImageCleanup } from '../apps/api/src/app'
import { PRODUCTION_LIMITS, makePasswordHasher, makeTokenService } from '../apps/api/src/features/auth'
import { quizImageKey } from '../apps/api/src/features/quiz-images'
import type { PrismaClient } from '../apps/api/src/generated/prisma/client'
import { parseEnv } from '../apps/api/src/shared/config'
import { type ImageStorage, assertImageKey, createPrismaClient } from '../apps/api/src/shared/infrastructure'

if (process.argv.length !== 3 || process.argv[2] !== '--synthetic') {
  throw new Error('Run with --synthetic; no existing database or bucket is accepted.')
}
const PG_IMAGE = 'postgres:18.6-alpine3.24@sha256:9ba53c7d41ea093baf5c1ba635ba5434c4f979880527d49bb7d9237d3193085b'
const DB = 'nataskium_r07_synthetic'
const PG_PORT = '5432'
const RUN_LABEL = 'io.nataskium.restore-drill'
const startupTimeoutMs = 30_000
const commandTimeoutMs = 60_000
const labelValue = randomUUID()
const password = randomBytes(18).toString('hex')
const root = fileURLToPath(new URL('../', import.meta.url))
const exec = promisify(execFile)
const dockerEnv = { PATH: process.env.PATH, HOME: process.env.HOME }
const runOptions = { env: dockerEnv, timeout: commandTimeoutMs }
const { stdout: currentContext } = await exec('docker', ['context', 'show'], runOptions)
const dockerContext = currentContext.trim()
assert.match(dockerContext, /^[A-Za-z0-9._-]+$/)
const docker = async (args: string[]) => (await exec('docker', ['--context', dockerContext, ...args], runOptions)).stdout.trim()
const socketEndpoint = await docker(['context', 'inspect', '--format', '{{(index .Endpoints "docker").Host}}'])
assert.ok(socketEndpoint.startsWith('unix:///'), 'A local Docker Unix socket is required.')
const passwordHasher = await makePasswordHasher()
const temp = await mkdtemp('/tmp/nataskium-r07-')
const disposals: Array<() => Promise<void>> = [() => rm(temp, { recursive: true, force: true })]

async function startDatabase(name: 'source' | 'restored') {
  const id = await docker([
    'run', '--detach', '--rm', '--pull=never', '--network=none', '--tmpfs', '/var/lib/postgresql',
    '--name', 'nataskium-r07-' + labelValue + '-' + name, '--label', RUN_LABEL + '=' + labelValue,
    '--env', 'POSTGRES_USER=' + DB, '--env', 'POSTGRES_DB=' + DB, '--env', 'POSTGRES_PASSWORD=' + password,
    PG_IMAGE,
  ])
  assert.match(id, /^[0-9a-f]{64}$/)
  const ownershipLabel = '{{index .Config.Labels "' + RUN_LABEL + '"}}'
  disposals.push(async () => {
    assert.equal(await docker(['inspect', '--format', ownershipLabel, id]), labelValue)
    await docker(['stop', '--time', '4', id])
  })
  const scope = await docker(['inspect', '--format', ownershipLabel + ' {{.HostConfig.NetworkMode}} {{json .HostConfig.PortBindings}}', id])
  assert.match(scope, new RegExp('^' + labelValue + ' none (?:\\{\\}|null)$'))
  const pg = (...args: string[]) => docker(['exec', id, ...args])
  const deadline = Date.now() + startupTimeoutMs
  for (;;) {
    try {
      await pg('pg_isready', '-q', '-h', '127.0.0.1', '-U', DB, '-d', DB)
      break
    } catch (error) {
      if (Date.now() >= deadline) throw error
      await delay(250)
    }
  }

  // Prisma и PostgreSQL обмениваются данными через приватный Unix-сокет и docker exec.
  // Контейнер не публикует порт, а с Mac нет соединения с тестовой/рабочей базой.
  const socketDir = join(temp, name)
  await mkdir(socketDir, { mode: 0o700 })
  const streams = new Set<ReturnType<typeof spawn>>()
  const server = createServer((socket) => {
    const child = spawn('docker', ['--context', dockerContext, 'exec', '-i', id, '/bin/busybox', 'nc', '-n', '127.0.0.1', PG_PORT], {
      env: dockerEnv, stdio: ['pipe', 'pipe', 'ignore'],
    })
    streams.add(child)
    child.on('error', () => socket.destroy())
    child.stdin.on('error', () => socket.destroy())
    socket.on('error', () => socket.destroy())
    socket.on('close', () => child.kill())
    child.on('close', () => { streams.delete(child); socket.destroy() })
    socket.pipe(child.stdin)
    child.stdout.pipe(socket)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(join(socketDir, '.s.PGSQL.' + PG_PORT), resolve)
  })
  disposals.push(async () => {
    for (const child of streams) child.kill()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })
  const url = new URL('postgresql://' + DB + ':' + password + '@localhost:' + PG_PORT + '/' + DB)
  url.searchParams.set('host', socketDir)
  const prisma = createPrismaClient(url.href)
  disposals.push(() => prisma.$disconnect())
  const rows = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
  assert.equal(rows[0]?.name, DB)
  return { id, pg, prisma, url: url.href }
}

async function applyMigrations(databaseUrl: string) {
  // Не используем конфиг приложения: он загружает локальный .env.
  const config = join(temp, 'prisma.config.mjs')
  const locations = { schema: join(root, 'apps/api/prisma/schema.prisma'), migrations: { path: join(root, 'apps/api/prisma/migrations') } }
  await writeFile(config, 'export default {...' + JSON.stringify(locations) + ', datasource: { url: process.env.DRILL_DATABASE_URL }}\n', { mode: 0o600 })
  await exec(process.execPath, [join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', config], {
    timeout: commandTimeoutMs,
    cwd: temp,
    env: { PATH: process.env.PATH, HOME: temp, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1', DRILL_DATABASE_URL: databaseUrl },
  })
}

const imageOrigin = 'https://r07-images.example.test'
const webOrigin = 'http://localhost:3000'
const keyPrefix = 'quiz-images/'
const imageTtlAgo = new Date(Date.now() - 48 * 60 * 60 * 1000)
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

function fileBucket(base: string) {
  const path = (key: string) => { assertImageKey(key); return join(base, key) }
  const route = new Hono()
  route.get('/quiz-images/:name', async (c) => {
    try { return c.body(new Uint8Array(await readFile(path(keyPrefix + c.req.param('name')))), 200, { 'content-type': 'image/webp' }) }
    catch { return c.notFound() }
  })
  const storage: ImageStorage = {
    async put(key, bytes) { await writeFile(path(key), bytes, { flag: 'wx' }) },
    async copy(from, to) { await copyFile(path(from), path(to)) },
    async remove(keys) { await Promise.all(keys.map((key) => rm(path(key), { force: true }))) },
    async listObjects(prefix, onPage) {
      assert.equal(prefix, keyPrefix)
      const page = await Promise.all((await readdir(join(base, keyPrefix))).sort().map(async (file) => {
        const key = keyPrefix + file
        return { key, lastModified: (await stat(path(key))).mtime }
      }))
      if (!onPage) return page
      await onPage(page)
      return []
    },
    publicUrl(key) { path(key); return imageOrigin + '/' + key },
  }
  return {
    storage, path,
    async objects() {
      const keys = await storage.listObjects(keyPrefix)
      return Promise.all(keys.map(async ({ key, lastModified }) => [key, lastModified, sha256(await readFile(path(key)))]))
    },
    async get(url: string) { assert.equal(new URL(url).origin, imageOrigin); return route.request(url) },
  }
}

const credentials = { JWT_SECRET: randomBytes(32).toString('hex'), HMAC_SECRET: randomBytes(32).toString('hex') }
function environment(databaseUrl: string) {
  return parseEnv({
    NODE_ENV: 'test', DATABASE_URL: databaseUrl, WEB_ORIGIN: webOrigin, ...credentials, IMAGE_STORAGE_RECONCILE: 'preview',
  })
}
function appFor(database: { url: string; prisma: PrismaClient }, imageStorage: ImageStorage) {
  const noMail = async () => { throw new Error('Mail is disabled in this drill') }
  return createApp({
    env: environment(database.url), prisma: database.prisma, imageStorage, passwordHasher, limits: PRODUCTION_LIMITS,
    googleIdentity: null, aiProvider: null, aiBudgets: 'memory',
    emailSender: {
      sendVerificationEmail: noMail, sendAccountExistsEmail: noMail, sendPasswordResetEmail: noMail,
      sendPasswordChangedEmail: noMail, sendGoogleLinkedEmail: noMail, sendAccountDeletedEmail: noMail,
    },
  })
}

function teacherApi(app: ReturnType<typeof createApp>, token: string) {
  return (method: string, url: string, data?: FormData | object) => {
    const headers = { origin: webOrigin, authorization: 'Bearer ' + token }
    const init = data === undefined || data instanceof FormData
      ? { method, headers, body: data as FormData | undefined }
      : { method, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(data) }
    return app.request(url, init, { incoming: { socket: { remoteAddress: '127.0.0.1' } } })
  }
}

async function upload(call: ReturnType<typeof teacherApi>, color: string) {
  const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: color } }).png().toBuffer()
  const form = new FormData()
  form.append('file', new File([new Uint8Array(png)], 'synthetic.png', { type: 'image/png' }))
  const response = await call('POST', '/api/quiz-images', form)
  assert.equal(response.status, 201)
  return imageUploadResponseSchema.parse(await response.json()).image.id
}

async function createQuiz(call: ReturnType<typeof teacherApi>, imageId: string, optionId: string | null) {
  const response = await call('POST', '/api/quizzes', {
    title: 'R07 synthetic restore', showAnswers: false, gradingScale: null,
    questions: [{ text: 'Найди синий квадрат', imageId, options: [
      { text: 'Синий', imageId: optionId, isCorrect: true }, { text: 'Зелёный', imageId: null, isCorrect: false },
    ] }],
  })
  assert.equal(response.status, 201)
  return quizResponseSchema.parse(await response.json()).quiz
}

async function observePreview(prisma: PrismaClient, bucket: ReturnType<typeof fileBucket>, expected: number, url: string) {
  const before = await bucket.objects()
  const rows = () => Promise.all([
    prisma.quizImage.findMany({ orderBy: { id: 'asc' } }),
    prisma.pendingImageDeletion.findMany({ orderBy: { id: 'asc' } }),
  ])
  const dbBefore = await rows()
  let writes = 0
  const forbidden = async () => { writes++; throw new Error('Preview attempted a storage mutation') }
  const previewLog: unknown[] = []
  const print = console.log
  const errors = console.error
  let cleanupErrors = 0
  try {
    console.log = (msg, data) => { if (msg === '[image-cleanup] reconciliation preview') previewLog.push(data) }
    console.error = () => { cleanupErrors++ }
    await createImageCleanup(prisma, { ...bucket.storage, put: forbidden, copy: forbidden, remove: forbidden }, {
      reconcileStorage: environment(url).IMAGE_STORAGE_RECONCILE,
    })()
  } finally {
    console.log = print
    console.error = errors
  }
  assert.equal(cleanupErrors, 0)
  assert.deepEqual(previewLog, [{ candidates: expected, emptyDatabase: false, exceedsLimit: false }])
  assert.equal(writes, 0)
  assert.deepEqual(await rows(), dbBefore)
  assert.deepEqual(await bucket.objects(), before)
}

let stage = 'starting isolated databases'
try {
  const source = await startDatabase('source')
  const restored = await startDatabase('restored')
  stage = 'applying current migrations to the synthetic source'
  await applyMigrations(source.url)

  stage = 'creating a synthetic assignment and actual WebP files'
  const sourceDir = join(temp, 'source-objects')
  const pairedDir = join(temp, 'paired-objects')
  const newerDir = join(temp, 'newer-objects')
  await mkdir(join(sourceDir, keyPrefix), { recursive: true })
  const original = fileBucket(sourceDir)
  const teacher = await source.prisma.teacher.create({
    data: { email: 'synthetic-restore@example.test', passwordHash: await passwordHasher.hash(randomUUID()) },
  })
  const tokens = makeTokenService({ jwtSecret: credentials.JWT_SECRET, hmacSecret: credentials.HMAC_SECRET })
  const token = await tokens.signAccessToken(teacher.id)
  const call = teacherApi(appFor(source, original.storage), token)
  const questionId = await upload(call, '#0044ff')
  const optionId = await upload(call, '#0044dd')
  const oldDetached = await upload(call, '#ff6600')
  await source.prisma.quizImage.update({ where: { id: oldDetached }, data: { createdAt: imageTtlAgo } })
  const queued = await upload(call, '#4400ee')
  await source.prisma.quizImage.delete({ where: { id: queued } })
  assert.equal(await source.prisma.pendingImageDeletion.count({ where: { id: queued } }), 1)
  const quiz = await createQuiz(call, questionId, optionId)
  assert.equal((await call('DELETE', '/api/quizzes/' + quiz.id)).status, 204)
  const imageHashes = new Map(await Promise.all([questionId, optionId].map(async (id) =>
    [id, sha256(await readFile(original.path(quizImageKey(id))))] as const,
  )))
  assert.equal(new Set(imageHashes.values()).size, 2)

  stage = 'dumping PostgreSQL and copying the paired objects'
  const archive = join(temp, 'paired.dump')
  await source.pg('pg_dump', '-U', DB, '-d', DB, '--format=custom', '--no-owner', '--no-acl', '--file=/tmp/paired.dump')
  await docker(['cp', source.id + ':/tmp/paired.dump', archive])
  await cp(sourceDir, pairedDir, { recursive: true, preserveTimestamps: true })
  const laterId = await upload(call, '#00ff88')
  await createQuiz(call, laterId, null)
  await utimes(original.path(quizImageKey(laterId)), imageTtlAgo, imageTtlAgo)
  await cp(sourceDir, newerDir, { recursive: true, preserveTimestamps: true })

  stage = 'performing pg_restore to the empty, separate instance'
  await docker(['cp', archive, restored.id + ':/tmp/paired.dump'])
  await restored.pg('pg_restore', '-U', DB, '-d', DB, '--no-owner', '--no-acl', '--exit-on-error', '--single-transaction', '/tmp/paired.dump')
  assert.equal(await restored.prisma.quiz.count(), 1)
  assert.equal(await restored.prisma.quizImage.count({ where: { id: laterId } }), 0)
  assert.equal(await restored.prisma.pendingImageDeletion.count({ where: { id: queued } }), 1)
  assert.equal(await restored.prisma.quizImage.count({ where: { id: oldDetached, quizId: null } }), 1)

  stage = 'checking paired/unpaired previews are read-only'
  const paired = fileBucket(pairedDir)
  await observePreview(restored.prisma, paired, 0, restored.url)
  await observePreview(restored.prisma, fileBucket(newerDir), 1, restored.url)

  stage = 'restoring from trash and fetching image bytes via the returned URLs'
  const restoredApi = teacherApi(appFor(restored, paired.storage), token)
  const quizPath = '/api/quizzes/' + quiz.id
  assert.equal((await restoredApi('GET', quizPath)).status, 404)
  assert.equal((await restoredApi('POST', quizPath + '/restore')).status, 204)
  const editor = await restoredApi('GET', quizPath)
  assert.equal(editor.status, 200)
  const saved = quizResponseSchema.parse(await editor.json()).quiz
  const question = saved.questions[0]!
  assert.equal(question.imageId, questionId)
  const option = question.options.find((item) => item.isCorrect)
  assert.equal(option?.imageId, optionId)
  for (const [id, url] of [[questionId, question.imageUrl], [optionId, option.imageUrl]] as const) {
    assert.ok(url)
    const image = await paired.get(url)
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/webp')
    const bytes = new Uint8Array(await image.arrayBuffer())
    assert.equal(sha256(bytes), imageHashes.get(id))
    assert.equal((await sharp(bytes).metadata()).format, 'webp')
  }
  const play = await restoredApi('GET', '/api/play/' + quiz.shareToken)
  assert.equal(play.status, 200)
  assert.equal(playActivityResponseSchema.parse(await play.json()).type, 'quiz')
  console.log('R07 restore passed: isolated pg_dump/pg_restore, previews 0/1 with no changes, one recovered activity, two matching SHA-256 WebP responses.')
} catch (error) {
  console.error('R07 failed while ' + stage)
  if (error instanceof assert.AssertionError) console.error(error.message)
  else if (error instanceof Error) console.error(error.name)
  process.exitCode = 1
} finally {
  for (const dispose of disposals.reverse()) {
    try { await dispose() } catch {
      console.error('R07 could not clean one isolated resource; run label: ' + labelValue)
      process.exitCode = 1
    }
  }
}
