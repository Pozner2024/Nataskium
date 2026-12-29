import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDesk } from './build'
import { prepareDesk, STRIDE } from './index'

const checksum = (numbers: Uint32Array) => numbers.reduce((sum, x) => (sum * 31 + x) % 4294967291, 0)

describe('«Солнечный стол»: предметы', () => {
  const { vertices, indices, groups } = buildDesk()

  it('индексы и группы те же, что в прототипе', () => {
    expect(vertices.length / STRIDE).toBe(58567)
    expect(checksum(indices)).toBe(380344052)
    expect(groups.map(({ name }) => name)).toEqual(['desk', 'plant', 'base', 'lid', 'mouse', 'book0', 'book1', 'book2', 'coaster', 'mug'])
    expect(groups.at(-1)!.end).toBe(indices.length)
  })

  it('в вершинах только числа', () => {
    expect(vertices.every(Number.isFinite)).toBe(true)
  })
})

describe('«Солнечный стол»: расчёт в воркере', () => {
  const mesh = { vertices: new Float32Array(12), indices: new Uint32Array(3), groups: [] }
  const workers: FakeWorker[] = []
  let reply: 'mesh' | 'error' | 'silence'

  class FakeWorker {
    onmessage?: (event: { data: unknown }) => void
    onerror?: (event: { preventDefault: () => void }) => void
    terminate = vi.fn()
    postMessage = vi.fn(() => {
      queueMicrotask(() => {
        if (reply === 'mesh') this.onmessage?.({ data: mesh })
        if (reply === 'error') this.onerror?.({ preventDefault: vi.fn() })
      })
    })

    constructor() {
      workers.push(this)
    }
  }

  beforeEach(() => {
    workers.length = 0
    reply = 'mesh'
    vi.stubGlobal('Worker', FakeWorker)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('закрывает воркер после ответа', async () => {
    await expect(prepareDesk(new AbortController().signal)).resolves.toBe(mesh)
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('ошибка воркера завершает расчёт и закрывает воркер', async () => {
    reply = 'error'
    await expect(prepareDesk(new AbortController().signal)).rejects.toThrow('Воркер стола не запустился')
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('отмена закрывает воркер', async () => {
    reply = 'silence'
    const abort = new AbortController()
    const result = prepareDesk(abort.signal)
    abort.abort()
    await expect(result).rejects.toBe(abort.signal.reason)
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('уже отменённый расчёт воркер не запускает', async () => {
    await expect(prepareDesk(AbortSignal.abort())).rejects.toThrow()
    expect(workers).toHaveLength(0)
  })
})
