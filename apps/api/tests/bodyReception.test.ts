import { once } from 'node:events'
import type { Server } from 'node:http'
import { connect, type AddressInfo, type Socket } from 'node:net'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { afterEach, describe, expect, it } from 'vitest'
import { makeBodyReceptionGuard, makeErrorHandler } from '../src/shared/middleware'

const TIMEOUT_MS = 300
const LONG_TIMEOUT_MS = 60_000

let server: Server | undefined
const sockets: Socket[] = []

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy()
  if (server === undefined) return
  server.close()
  await once(server, 'close')
  server = undefined
})

// Настоящий сервер: app.request не создаёт соединения, а проверяется именно оно
async function start(limits: { timeoutMs: number; total: number; perIp: number }) {
  const app = new Hono()
  app.onError(makeErrorHandler(false))
  app.use(
    makeBodyReceptionGuard({
      timeoutMs: limits.timeoutMs,
      concurrent: { total: limits.total, perIp: limits.perIp },
      clientIp: (c) => c.req.header('x-test-ip') ?? 'default',
      isExempt: (c) => c.req.path === '/upload',
    }),
  )
  app.get('/', (c) => c.text('ok'))
  app.post('/ignore', (c) => c.text('ok'))
  app.post('*', async (c) => c.text(await c.req.text()))
  server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }) as Server
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  const post = (ip: string, path = '/') =>
    fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: 'hello', headers: { 'x-test-ip': ip } })
  return { port, post }
}

async function sendUnfinished(port: number, ip: string, path = '/'): Promise<Socket> {
  const socket = connect(port, '127.0.0.1')
  sockets.push(socket)
  socket.on('error', () => {})
  await once(socket, 'connect')
  socket.write(`POST ${path} HTTP/1.1\r\nHost: x\r\nX-Test-Ip: ${ip}\r\nContent-Length: 100\r\n\r\nhe`)
  return socket
}

describe('makeBodyReceptionGuard', () => {
  it('недосланное тело: соединение закрывается по времени, место освобождается', async () => {
    const { port, post } = await start({ timeoutMs: TIMEOUT_MS, total: 1, perIp: 1 })
    const socket = await sendUnfinished(port, 'a')

    await expect.poll(async () => (await post('a')).status).toBe(503)
    await once(socket.resume(), 'close')
    await expect.poll(async () => (await post('a')).status).toBe(200)
  })

  it('лимит на адрес не мешает другим адресам и запросам без тела', async () => {
    const { port, post } = await start({ timeoutMs: LONG_TIMEOUT_MS, total: 10, perIp: 2 })
    await sendUnfinished(port, 'a')
    await sendUnfinished(port, 'a')

    await expect.poll(async () => (await post('a')).status).toBe(503)
    expect((await post('b')).status).toBe(200)
    expect((await fetch(`http://127.0.0.1:${port}/`, { headers: { 'x-test-ip': 'a' } })).status).toBe(200)
  })

  it('обрыв соединения клиентом освобождает место', async () => {
    const { port, post } = await start({ timeoutMs: LONG_TIMEOUT_MS, total: 1, perIp: 1 })
    const socket = await sendUnfinished(port, 'a')
    await expect.poll(async () => (await post('a')).status).toBe(503)

    socket.destroy()
    await expect.poll(async () => (await post('a')).status).toBe(200)
  })

  it('обычные запросы подряд места не копят, даже если маршрут тело не читает', async () => {
    const { post } = await start({ timeoutMs: LONG_TIMEOUT_MS, total: 1, perIp: 1 })

    for (let i = 0; i < 5; i++) {
      await expect.poll(async () => (await post('a', '/ignore')).status).toBe(200)
      await expect.poll(async () => (await post('a')).status).toBe(200)
    }
  })

  it('ответ без чтения недосланного тела освобождает место, не дожидаясь таймера', async () => {
    const { port, post } = await start({ timeoutMs: LONG_TIMEOUT_MS, total: 1, perIp: 1 })
    const socket = await sendUnfinished(port, 'a', '/ignore')
    socket.resume()

    await once(socket, 'close')
    await expect.poll(async () => (await post('a')).status, { timeout: 5_000 }).toBe(200)
  })

  it('GET с недосланным телом закрывает соединение после ответа и не оставляет сокет без слота', async () => {
    const { port, post } = await start({ timeoutMs: LONG_TIMEOUT_MS, total: 1, perIp: 1 })
    const socket = connect(port, '127.0.0.1')
    sockets.push(socket)
    socket.on('error', () => {})
    await once(socket, 'connect')
    socket.write('GET / HTTP/1.1\r\nHost: x\r\nX-Test-Ip: a\r\nContent-Length: 100\r\n\r\nhe')
    socket.resume()

    await once(socket, 'close')
    expect((await post('a')).status).toBe(200)
  })

  it('маршрут-исключение ни времени, ни мест не тратит', async () => {
    const { port, post } = await start({ timeoutMs: TIMEOUT_MS, total: 1, perIp: 1 })
    const socket = await sendUnfinished(port, 'a', '/upload')
    await new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS * 2))

    expect(socket.closed).toBe(false)
    expect((await post('a')).status).toBe(200)
  })
})
