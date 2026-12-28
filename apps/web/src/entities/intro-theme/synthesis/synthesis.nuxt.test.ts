import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createThemeSound } from '../nataskium/sound'

const CUES = { select: { url: '/select.mp3', volume: 1 }, wrong: { url: '/wrong.mp3', volume: 1 } }

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { preventDefault: () => void }) => void) | null = null
  terminate = vi.fn()
  send(name: string) {
    this.onmessage?.({ data: { name, wav: new ArrayBuffer(4) } })
  }
}

describe('синтез звуков темы', () => {
  let worker: FakeWorker
  let started: number
  const load = vi.fn((_url: string) => Promise.resolve(new Response(new ArrayBuffer(8))))
  const decode = vi.fn((_data: ArrayBuffer) => Promise.resolve({}))
  const createWorker = vi.fn(() => worker as unknown as Worker)
  const requested = () => load.mock.calls.map(([url]) => url)
  const create = () => createThemeSound(CUES, undefined, { createWorker, urls: { select: '/select.mp3' } })

  beforeEach(() => {
    worker = new FakeWorker()
    started = 0
    vi.clearAllMocks()
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('fetch', load)
    vi.stubGlobal('AudioContext', class {
      state = 'running'
      destination = {}
      resume = async () => {}
      close = async () => {}
      decodeAudioData = decode
      createGain = () => ({ gain: { value: 1 }, connect: (target: unknown) => target })
      createBufferSource = () => ({ connect: (target: unknown) => target, start: () => started++, stop: () => {} })
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('посчитанный на обложке звук играет, его файл не скачивается', async () => {
    const sound = create()
    sound.preload?.()
    worker.send('select')
    await flushPromises()
    sound.unlock()
    await flushPromises()
    sound.play('select')
    expect(started).toBe(1)
    expect(requested()).toEqual(['/wrong.mp3'])
    expect(createWorker).toHaveBeenCalledOnce()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('«Начать» нажали до конца расчёта — звук берётся из файла', async () => {
    const sound = create()
    sound.preload?.()
    sound.unlock()
    await flushPromises()
    sound.play('select')
    expect(started).toBe(1)
    expect(requested()).toContain('/select.mp3')
  })

  it('запасной файл интро скачивается один раз, даже если интро началось до его прихода', async () => {
    load.mockImplementation(() => new Promise<Response>(() => {}))
    const sound = createThemeSound(CUES, '/intro.mp3', { createWorker, urls: { intro: '/intro.mp3' } })
    sound.preload?.()
    sound.unlock()
    sound.playIntro?.()
    worker.onerror?.({ preventDefault: () => {} })
    await flushPromises()
    load.mockImplementation(() => Promise.resolve(new Response(new ArrayBuffer(8))))
    expect(requested().filter(url => url === '/intro.mp3')).toHaveLength(1)
  })

  it.each([
    ['воркер сломался', () => worker.onerror?.({ preventDefault: () => {} })],
    ['воркеров нет', () => {}],
  ])('%s — звук берётся из файла', async (name, fail) => {
    if (name === 'воркеров нет') vi.stubGlobal('Worker', undefined)
    const sound = create()
    sound.preload?.()
    fail()
    await flushPromises()
    sound.unlock()
    await flushPromises()
    sound.play('select')
    expect(started).toBe(1)
    expect(requested()).toContain('/select.mp3')
  })

  it('уход со страницы останавливает расчёт и ничего не скачивает', async () => {
    const sound = create()
    sound.preload?.()
    load.mockClear()
    sound.dispose()
    await flushPromises()
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(load).not.toHaveBeenCalled()
  })
})
