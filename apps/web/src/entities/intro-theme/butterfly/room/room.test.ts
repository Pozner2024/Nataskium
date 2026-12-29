import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareRoom } from './index'

describe('«Бабочка»: расчёт класса в воркере', () => {
  const room = { vertices: new Float32Array(9), indices: new Uint32Array(3), groups: [] }
  const workers: FakeWorker[] = []
  let reply: 'room' | 'error' | 'silence'

  class FakeWorker {
    onmessage?: (event: { data: unknown }) => void
    onerror?: (event: { preventDefault: () => void }) => void
    terminate = vi.fn()
    postMessage = vi.fn(() => {
      queueMicrotask(() => {
        if (reply === 'room') this.onmessage?.({ data: room })
        if (reply === 'error') this.onerror?.({ preventDefault: vi.fn() })
      })
    })

    constructor() {
      workers.push(this)
    }
  }

  beforeEach(() => {
    workers.length = 0
    reply = 'room'
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ArrayBuffer(8))))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('передаёт модели воркеру без копирования и закрывает его после ответа', async () => {
    await expect(prepareRoom(new AbortController().signal)).resolves.toBe(room)
    const models = expect.any(ArrayBuffer)
    expect(workers[0]!.postMessage).toHaveBeenCalledWith(models, [models])
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('ошибка воркера завершает расчёт и закрывает воркер', async () => {
    reply = 'error'
    await expect(prepareRoom(new AbortController().signal)).rejects.toThrow('Воркер класса не запустился')
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('отмена во время расчёта закрывает воркер', async () => {
    reply = 'silence'
    const abort = new AbortController()
    const result = prepareRoom(abort.signal)
    await vi.waitFor(() => expect(workers).toHaveLength(1))
    abort.abort()
    await expect(result).rejects.toThrow()
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('без моделей воркер не запускается', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
    await expect(prepareRoom(new AbortController().signal)).rejects.toThrow('Модели класса не загрузились')
    expect(workers).toHaveLength(0)
  })

  it('отмена во время загрузки моделей не запускает воркер', async () => {
    const abort = new AbortController()
    vi.stubGlobal('fetch', vi.fn(async () => {
      abort.abort()
      return new Response(new ArrayBuffer(8))
    }))
    await expect(prepareRoom(abort.signal)).rejects.toThrow()
    expect(workers).toHaveLength(0)
  })
})
