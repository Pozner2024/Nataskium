import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

const HOST = '127.0.0.1'
const PORT = '31872'
const ORIGIN = `http://${HOST}:${PORT}`
const START_ATTEMPTS = 100
const RETRY_MS = 100
const TIMEOUT_MS = 5_000
const PAGES = ['/', '/en', '/de', '/fr', '/auth/login', '/teacher', '/play/example', '/library', '/privacy', '/refund']
const server = spawn(process.execPath, ['apps/web/.output/server/index.mjs'], {
  env: { NODE_ENV: 'production', HOST, PORT, PATH: process.env.PATH },
  stdio: ['ignore', 'ignore', 'inherit'],
})

async function readPage(path) {
  const response = await fetch(ORIGIN + path, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' })
  if (!response.ok) throw new Error(`Nuxt returned ${response.status} for ${path}`)
  return response.text()
}

async function waitForServer() {
  for (let attempt = 0; attempt < START_ATTEMPTS; attempt++) {
    if (server.exitCode !== null) throw new Error('Nuxt server stopped during CSP generation')
    try {
      await readPage('/')
      return
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED') throw error
      await sleep(RETRY_MS)
    }
  }
  throw new Error('Nuxt startup timeout')
}

// Только неизменяемые оболочки из собранного сервера, без данных пользователей.
function inlineHashes(html) {
  const hashes = []
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=|\btype=["']application\/(?:ld\+)?json["']/i.test(attributes) || !body.trim()) continue
    const digest = createHash('sha256').update(body.replace(/\r\n?/g, '\n')).digest('base64')
    hashes.push(`'sha256-${digest}'`)
  }
  if (!hashes.length) throw new Error('Missing inline Nuxt scripts')
  return hashes
}

try {
  await waitForServer()
  const hashes = new Set()
  for (const path of PAGES) {
    const first = inlineHashes(await readPage(path))
    const second = inlineHashes(await readPage(path))
    if (first.join(' ') !== second.join(' ')) throw new Error(`Unstable CSP hashes for ${path}`)
    for (const hash of first) hashes.add(hash)
  }
  console.log([...hashes].join(' '))
} finally {
  server.kill()
}
