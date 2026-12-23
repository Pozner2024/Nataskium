// Резервная копия рабочей БД и картинок. Запускается на сервере по расписанию (docs/architecture.md).
// Картинки неизменяемы (имя — UUID), поэтому лежат в общей папке и докачиваются, а не копируются заново
import { spawn } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { parseArgs, parseEnv } from 'node:util'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DEFAULT_RETENTION_DAYS = 14
const DOWNLOAD_TIMEOUT_MS = 30_000
const MAX_NETWORK_FAILURES_IN_ROW = 5
const PARTIAL_SUFFIX = '.partial'
// Копия другого, ещё идущего запуска моложе суток
const PARTIAL_MAX_AGE_MS = MS_PER_DAY
const COPY_NAME = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/
const IMAGE_ID = /^[0-9a-f-]{36}$/
const PRIVATE_DIR = { recursive: true, mode: 0o700 }
const PRIVATE_FILE_MODE = 0o600

const { values: args } = parseArgs({
  options: {
    dir: { type: 'string' },
    'env-file': { type: 'string', default: '.env.production' },
    project: { type: 'string', default: 'nataskium-production' },
    'retention-days': { type: 'string', default: String(DEFAULT_RETENTION_DAYS) },
  },
})
const retentionDays = Number(args['retention-days'])
if (!args.dir || !Number.isInteger(retentionDays) || retentionDays < 1) {
  throw new Error('Usage: node scripts/backup.mjs --dir <folder outside the project> [--env-file .env.production] [--retention-days 14]')
}
const imagesBaseUrl = parseEnv(readFileSync(args['env-file'], 'utf8')).IMAGES_PUBLIC_BASE_URL
if (!imagesBaseUrl) throw new Error('IMAGES_PUBLIC_BASE_URL is missing in the env file')

const compose = ['compose', '--env-file', args['env-file'], '-p', args.project, '-f', 'docker-compose.production.yml']

const createdAt = (name) => Date.parse(name.replace(/T(\d{2})-(\d{2})-(\d{2})Z/, 'T$1:$2:$3Z'))

async function inDatabase(command, { input, output }) {
  const child = spawn('docker', [...compose, 'exec', '-T', 'db', ...command], { stdio: ['pipe', 'pipe', 'inherit'] })
  const exited = new Promise((resolve, reject) => child.once('error', reject).once('close', resolve))
  const written = input ? pipeline(createReadStream(input), child.stdin) : child.stdin.end()
  await Promise.all([pipeline(child.stdout, output), written])
  const code = await exited
  if (code !== 0) throw new Error(`${command[0]} failed with code ${code}`)
}

async function dumpDatabase(folder) {
  const partial = join(folder, 'database.dump.partial')
  await inDatabase(['pg_dump', '-U', 'nataskium_owner', '-d', 'nataskium', '--format=custom'], {
    output: createWriteStream(partial, { mode: PRIVATE_FILE_MODE }),
  })
  // Полное чтение, а не --list: оглавление лежит в начале файла и читается даже у обрезанной копии
  await inDatabase(['pg_restore', '--file=/dev/null'], { input: partial, output: createWriteStream('/dev/null') })
  await rename(partial, join(folder, 'database.dump'))
}

async function listImageIds(folder) {
  const file = join(folder, 'images.txt')
  await inDatabase(['psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-U', 'nataskium_owner', '-d', 'nataskium', '-c', 'SELECT id FROM quiz_images ORDER BY id'], {
    output: createWriteStream(file, { mode: PRIVATE_FILE_MODE }),
  })
  return (await readFile(file, 'utf8')).split('\n').filter((id) => IMAGE_ID.test(id))
}

// Хранилище не отвечает — остальные картинки не запрашиваются: иначе тайм-ауты сложились бы в часы
let networkFailuresInRow = 0

// Сбой сети — недостающая картинка (код 2), а не повод выбросить готовую копию БД
async function fetchImage(id) {
  if (networkFailuresInRow >= MAX_NETWORK_FAILURES_IN_ROW) return null
  try {
    const response = await fetch(`${imagesBaseUrl}/quiz-images/${id}.webp`, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })
    const image = response.ok ? new Uint8Array(await response.arrayBuffer()) : null
    networkFailuresInRow = 0
    return image
  } catch {
    networkFailuresInRow++
    return null
  }
}

async function downloadImage(id, imagesDir) {
  const target = join(imagesDir, `${id}.webp`)
  if (existsSync(target)) return true
  const image = await fetchImage(id)
  if (image === null) return false
  await writeFile(`${target}.partial`, image, { mode: PRIVATE_FILE_MODE })
  await rename(`${target}.partial`, target)
  return true
}

// Внезапная остановка сервера оставляет папку .partial с данными учителей: catch внизу её уже не удалит
async function removeAbandoned(root) {
  const oldest = Date.now() - PARTIAL_MAX_AGE_MS
  for (const folder of await readdir(root)) {
    const name = folder.slice(0, -PARTIAL_SUFFIX.length)
    if (!folder.endsWith(PARTIAL_SUFFIX) || !COPY_NAME.test(name) || createdAt(name) >= oldest) continue
    await rm(join(root, folder), { recursive: true })
  }
}

// Картинка, которой нет ни в одной оставшейся копии, удаляется: иначе данные удалённых учителей хранились бы вечно
async function removeExpired(root, imagesDir) {
  const copies = (await readdir(root)).filter((name) => COPY_NAME.test(name))
  const oldest = Date.now() - retentionDays * MS_PER_DAY
  const expired = copies.filter((name) => createdAt(name) < oldest)
  for (const name of expired) await rm(join(root, name), { recursive: true })

  const kept = new Set()
  for (const name of copies.filter((copy) => !expired.includes(copy))) {
    for (const id of (await readFile(join(root, name, 'images.txt'), 'utf8')).split('\n')) kept.add(`${id}.webp`)
  }
  for (const file of await readdir(imagesDir)) if (!kept.has(file)) await rm(join(imagesDir, file))
}

const imagesDir = join(args.dir, 'images')
const name = `${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}Z`
const partial = join(args.dir, `${name}${PARTIAL_SUFFIX}`)
await mkdir(imagesDir, PRIVATE_DIR)
await mkdir(partial, PRIVATE_DIR)
try {
  await dumpDatabase(partial)
  const ids = await listImageIds(partial)
  let missing = 0
  for (const id of ids) if (!(await downloadImage(id, imagesDir))) missing++
  await rename(partial, join(args.dir, name))
  console.info(`Backup ${name}: ${ids.length} images, ${missing} missing in storage`)
  if (missing > 0) process.exitCode = 2
} catch (error) {
  await rm(partial, { recursive: true, force: true })
  console.error('Backup failed:', error instanceof Error ? error.message : 'unknown error')
  process.exitCode = 1
}

// Уборка отдельно от копии: её сбой не должен выглядеть как «копия не создана»
try {
  await removeAbandoned(args.dir)
  // Старые копии удаляются только после удачной новой
  if (process.exitCode !== 1) await removeExpired(args.dir, imagesDir)
} catch (error) {
  console.error('Cleanup of old backups failed:', error instanceof Error ? error.message : 'unknown error')
  process.exitCode ??= 3
}
