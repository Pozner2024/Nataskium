import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from './grains.worker'
import { pickTier, prepareRoutes } from './prepare'

const { loadPhoto } = vi.hoisted(() => ({ loadPhoto: vi.fn() }))
vi.mock('./photo', () => ({ loadPhoto }))

describe('«Пески времени» кодом: расчёт в воркерах', () => {
  const workers: FakeWorker[] = []
  let isSilent = false
  class FakeWorker {
    onmessage?: (event: { data: unknown }) => void
    onerror?: (event: { preventDefault: () => void }) => void
    terminate = vi.fn()
    tasks: Task[] = []
    constructor() {
      workers.push(this)
    }
    postMessage(task: Task) {
      this.tasks.push(task)
      if (!isSilent) queueMicrotask(() => this.onmessage?.({ data: task.kind === 'shot' ? { name: task.monument } : new ArrayBuffer(8) }))
    }
  }

  beforeEach(() => {
    workers.length = 0
    isSilent = false
    loadPhoto.mockImplementation(async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }))
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('считает три маршрута между четырьмя постройками и закрывает воркеры', async () => {
    const routes = await Promise.all(prepareRoutes('mobile', new AbortController().signal))
    expect(routes).toHaveLength(3)
    const planned = workers.flatMap(({ tasks }) => tasks).filter((task) => task.kind === 'route')
    expect(planned.map(({ from, to }) => [from, to])).toEqual(expect.arrayContaining([
      [{ name: 'pyramid' }, { name: 'temple' }],
      [{ name: 'temple' }, { name: 'castle' }],
      [{ name: 'castle' }, { name: 'locomotive' }],
    ]))
    await vi.waitFor(() => workers.forEach((worker) => expect(worker.terminate).toHaveBeenCalledOnce()))
  })

  it('одно ядро остаётся странице, на двухъядерном устройстве работает один воркер', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 })
    await Promise.all(prepareRoutes('weak', new AbortController().signal))
    expect(workers).toHaveLength(1)
  })

  it('первый маршрут не ждёт снимков остальных построек', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 })
    await Promise.all(prepareRoutes('weak', new AbortController().signal))
    expect(workers[0]!.tasks.map((task) => (task.kind === 'shot' ? task.monument : 'route'))).toEqual(['pyramid', 'temple', 'route', 'castle', 'route', 'locomotive', 'route'])
  })

  it('отмена закрывает воркеры и не оставляет ожидающих', async () => {
    isSilent = true
    const abort = new AbortController()
    const routes = prepareRoutes('mobile', abort.signal)
    await vi.waitFor(() => expect(workers).not.toHaveLength(0))
    abort.abort()
    const results = await Promise.allSettled(routes)
    expect(results.every(({ status }) => status === 'rejected')).toBe(true)
    workers.forEach((worker) => expect(worker.terminate).toHaveBeenCalledOnce())
  })

  it('ошибка воркера сразу завершает расчёт', async () => {
    isSilent = true
    const routes = prepareRoutes('mobile', new AbortController().signal)
    await vi.waitFor(() => expect(workers).not.toHaveLength(0))
    workers[0]!.onerror!({ preventDefault: vi.fn() })
    expect((await Promise.allSettled(routes)).every(({ status }) => status === 'rejected')).toBe(true)
  })

  it('порядок расчёта не зависит от того, какой снимок загрузился первым', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 })
    const delays: Record<string, number> = { pyramid: 40, temple: 30, castle: 10, locomotive: 0 }
    loadPhoto.mockImplementation(async (monument: string) => {
      await new Promise((resolve) => setTimeout(resolve, delays[monument]))
      return { width: 1, height: 1, data: new Uint8ClampedArray(4) }
    })
    await Promise.all(prepareRoutes('weak', new AbortController().signal))
    expect(workers[0]!.tasks.slice(0, 3).map((task) => (task.kind === 'shot' ? task.monument : 'route'))).toEqual(['pyramid', 'temple', 'route'])
  })

  it('один снимок света не загрузился — нет только его маршрута, воркеры закрыты', async () => {
    loadPhoto.mockImplementation(async (monument: string) => {
      if (monument === 'locomotive') throw new Error('нет сети')
      return { width: 1, height: 1, data: new Uint8ClampedArray(4) }
    })
    const results = await Promise.allSettled(prepareRoutes('mobile', new AbortController().signal))
    expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'fulfilled', 'rejected'])
    expect(workers).not.toHaveLength(0)
    await vi.waitFor(() => workers.forEach((worker) => expect(worker.terminate).toHaveBeenCalledOnce()))
  })

  it('отмена во время загрузки снимков не запускает воркеры', async () => {
    const abort = new AbortController()
    const routes = prepareRoutes('mobile', abort.signal)
    abort.abort()
    expect((await Promise.allSettled(routes)).every(({ status }) => status === 'rejected')).toBe(true)
    expect(workers).toHaveLength(0)
  })

  it('слабое устройство получает лёгкую сцену', () => {
    expect(pickTier(900, 8)).toBe('desktop')
    expect(pickTier(375, 8)).toBe('mobile')
    expect(pickTier(900, 2)).toBe('weak')
    expect(pickTier(900, 8, 2)).toBe('weak')
  })
})
