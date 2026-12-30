import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildBlossom } from './build'
import { prepareBlossom, STRIDE } from './index'

const checksum = (numbers: Uint32Array) => numbers.reduce((sum, x) => (sum * 31 + x) % 4294967291, 0)

describe('«Цветение»: предметы', () => {
  const { vertices, indices, groups, clusters } = buildBlossom()

  it('сетка не изменилась: цветы те же, что утверждены', () => {
    expect(vertices.length / STRIDE).toBe(227171)
    expect(checksum(indices)).toBe(2338745956)
    expect(groups.map(({ name }) => name)).toEqual([
      'parapet', 'terrace', 'desk', 'vase', 'petal', 'branches', 'base', 'lid', 'book', 'journal', 'mug', 'pen', 'glasses', 'lenses',
    ])
    expect(groups.at(-1)!.end).toBe(indices.length)
  })

  it('куски веток покрывают всю группу без пропусков и повторов', () => {
    const { start, end } = groups.find(({ name }) => name === 'branches')!
    expect(clusters[0]!.start).toBe(start)
    expect(clusters.at(-1)!.end).toBe(end)
    clusters.slice(1).forEach((cluster, i) => expect(cluster.start).toBe(clusters[i]!.end))
  })

  it('в вершинах только числа', () => {
    expect(vertices.every(Number.isFinite)).toBe(true)
  })
})

describe('«Цветение»: расчёт в воркере', () => {
  const mesh = { vertices: new Float32Array(12), indices: new Uint32Array(3), groups: [], clusters: [] }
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
    await expect(prepareBlossom(new AbortController().signal)).resolves.toBe(mesh)
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('ошибка воркера завершает расчёт и закрывает воркер', async () => {
    reply = 'error'
    await expect(prepareBlossom(new AbortController().signal)).rejects.toThrow('Воркер террасы не запустился')
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('отмена закрывает воркер', async () => {
    reply = 'silence'
    const abort = new AbortController()
    const result = prepareBlossom(abort.signal)
    abort.abort()
    await expect(result).rejects.toBe(abort.signal.reason)
    expect(workers[0]!.terminate).toHaveBeenCalledOnce()
  })

  it('уже отменённый расчёт воркер не запускает', async () => {
    await expect(prepareBlossom(AbortSignal.abort())).rejects.toThrow()
    expect(workers).toHaveLength(0)
  })
})
