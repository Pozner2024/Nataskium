import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ContactMaps } from './prepareContacts'
import { prepareContactMaps } from './prepareContacts'
import { CONTACT_MAP_HEIGHT, CONTACT_MAP_WIDTH } from './contactMap'

class FakeWorker {
  static current: FakeWorker
  onmessage: ((message: MessageEvent<ContactMaps>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  onmessageerror: (() => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor() { FakeWorker.current = this }
}

afterEach(() => vi.unstubAllGlobals())

describe('контактные тени Стереометрии', () => {
  it('возвращает те же буферы, Worker не остаётся работать после результата', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const pending = prepareContactMaps([], [], new AbortController().signal)
    const worker = FakeWorker.current
    expect(worker.postMessage).toHaveBeenCalledWith({ street: [], city: [] })
    const maps = { street: new Uint8Array(8), city: new Uint8Array(8) }
    worker.onmessage?.({ data: maps } as MessageEvent<ContactMaps>)
    expect(await pending).toBe(maps)
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('отмена освобождает Worker и не запускает расчёт на главном потоке', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const controller = new AbortController()
    const pending = prepareContactMaps([], [], controller.signal)
    controller.abort()
    await expect(pending).rejects.toBe(controller.signal.reason)
    expect(FakeWorker.current.terminate).toHaveBeenCalledOnce()
  })

  it('без Worker расчёт даёт точные карты прежних размеров', async () => {
    vi.stubGlobal('Worker', undefined)
    const maps = await prepareContactMaps([], [], new AbortController().signal)
    expect(maps.street).toHaveLength(CONTACT_MAP_WIDTH * CONTACT_MAP_HEIGHT)
    expect(maps.city.every((shade) => shade === 0)).toBe(true)
  })
})
