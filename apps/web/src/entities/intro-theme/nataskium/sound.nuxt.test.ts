import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createNataskiumSound, createThemeSound } from './sound'

// 12 звуков темы, dot и correct используют один и тот же файл
const UNIQUE_SOUNDS_COUNT = 10

// Подмена Web Audio: проверяется, когда звук играет, а не сам звук
function fakeAudio() {
  const started: number[] = []
  const stopped: number[] = []
  const gains: Array<{ gain: { value: number } }> = []
  const decode = vi.fn(async () => ({}))
  let created = 0
  class FakeAudioContext {
    destination = {}
    constructor() {
      created++
    }
    resume = vi.fn(async () => {})
    close = vi.fn(async () => {})
    decodeAudioData = decode
    createGain() {
      const node = { gain: { value: 1 }, connect: (target: unknown) => target }
      gains.push(node)
      return node
    }
    createBufferSource() {
      const id = started.length + stopped.length + Math.random()
      return {
        buffer: null as unknown,
        onended: null as unknown,
        connect: (target: unknown) => target,
        start: () => started.push(id),
        stop: () => stopped.push(id),
      }
    }
  }
  return { FakeAudioContext, started, stopped, gains, decode, created: () => created }
}

describe('звуки темы Nataskium', () => {
  let audio: ReturnType<typeof fakeAudio>
  let fetchMock: ReturnType<typeof vi.fn<(url: string) => Promise<{ ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }>>>

  beforeEach(() => {
    audio = fakeAudio()
    fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }))
    vi.stubGlobal('AudioContext', audio.FakeAudioContext)
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('до «Начать» (unlock) звук не играет и аудио не создаётся', () => {
    const sound = createNataskiumSound()
    sound.play('head')
    expect(audio.created()).toBe(0)
    expect(audio.started).toHaveLength(0)
  })

  it('после unlock звуки загружаются и играют', async () => {
    const sound = createNataskiumSound()
    sound.unlock()
    await flushPromises()
    sound.play('head')
    sound.play('letter')
    expect(audio.started).toHaveLength(2)
  })

  it('выключенный звук глушится общей громкостью', async () => {
    const sound = createNataskiumSound()
    sound.unlock()
    await flushPromises()
    sound.setMuted(true)
    expect(audio.gains[0]?.gain.value).toBe(0)
  })

  it('«Пропустить» (stop) обрывает звучащее, а звуки игры после него играют', async () => {
    const sound = createNataskiumSound()
    sound.unlock()
    await flushPromises()
    sound.play('signal')
    sound.stop()
    sound.play('frame')
    expect(audio.stopped).toHaveLength(1)
    expect(audio.started).toHaveLength(2)
  })

  it('после ухода со страницы (dispose) звуки не играют', async () => {
    const sound = createNataskiumSound()
    sound.unlock()
    await flushPromises()
    sound.dispose()
    sound.play('frame')
    expect(audio.started).toHaveLength(0)
  })

  it('preload() загружает уникальные аудио-URL без создания AudioContext и не дублирует запросы при повторе', async () => {
    const sound = createNataskiumSound()

    sound.preload?.()

    expect(audio.created()).toBe(0)
    const urls = fetchMock.mock.calls.map(([url]) => url)
    expect(urls).toHaveLength(UNIQUE_SOUNDS_COUNT)
    expect(new Set(urls).size).toBe(UNIQUE_SOUNDS_COUNT)

    sound.preload?.()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(UNIQUE_SOUNDS_COUNT)
    expect(audio.created()).toBe(0)
  })

  it('preload() → unlock() переиспользует кэшированные промисы без повторного fetch и проигрывает звук', async () => {
    const sound = createNataskiumSound()

    sound.preload?.()
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(UNIQUE_SOUNDS_COUNT)

    sound.unlock()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(UNIQUE_SOUNDS_COUNT)
    expect(audio.decode).toHaveBeenCalledTimes(UNIQUE_SOUNDS_COUNT)
    sound.play('head')
    expect(audio.started).toHaveLength(1)
  })

  it('unlock и playIntro декодируют ещё не готовый звук интро только один раз', async () => {
    const sound = createThemeSound({}, '/intro.mp3')
    sound.preload?.()
    sound.unlock()
    sound.playIntro?.()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(audio.decode).toHaveBeenCalledOnce()
    expect(audio.started).toHaveLength(1)
    sound.preload?.()
    sound.playIntro?.()
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(audio.decode).toHaveBeenCalledOnce()
    expect(audio.started).toHaveLength(2)
    sound.dispose()
  })

  it('опоздавший звук интро догоняет сцену, а если она уже кончилась — не звучит', async () => {
    const start = vi.fn()
    const create = audio.FakeAudioContext.prototype.createBufferSource
    vi.spyOn(audio.FakeAudioContext.prototype, 'createBufferSource').mockImplementation(function (this: InstanceType<typeof audio.FakeAudioContext>) {
      return Object.assign(create.call(this), { start })
    })
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    async function playLate(seconds: number) {
      let finish: (buffer: object) => void = () => {}
      audio.decode.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
      const sound = createThemeSound({}, '/intro.mp3')
      sound.unlock()
      clock.mockReturnValue(1000)
      sound.playIntro?.()
      await flushPromises()
      clock.mockReturnValue(1000 + seconds * 1000)
      finish({ duration: 8 })
      await flushPromises()
      sound.dispose()
    }
    await playLate(1.5)
    expect(start).toHaveBeenLastCalledWith(0, 1.5)
    await playLate(0.01)
    expect(start).toHaveBeenLastCalledWith(0, 0)
    await playLate(9)
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('после ошибки декодера следующая попытка интро снова декодирует звук', async () => {
    const sound = createThemeSound({}, '/intro.mp3')
    audio.decode.mockRejectedValueOnce(new Error('decode'))
    sound.unlock()
    await flushPromises()
    expect(audio.started).toHaveLength(0)
    sound.playIntro?.()
    await flushPromises()
    expect(audio.decode).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(audio.started).toHaveLength(1)
    sound.dispose()
  })

  it('при сбое fetch (ok: false или reject) кэш для URL очищается и unlock() повторяет запрос', async () => {
    fetchMock
      .mockImplementationOnce(async () => ({ ok: false, arrayBuffer: async () => new ArrayBuffer(8) }))
      .mockImplementationOnce(async () => Promise.reject(new Error('network')))

    const sound = createNataskiumSound()
    sound.preload?.()
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(UNIQUE_SOUNDS_COUNT)

    sound.unlock()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(UNIQUE_SOUNDS_COUNT + 2)
    sound.play('head')
    sound.play('antenna')
    expect(audio.started).toHaveLength(2)
  })

  it('вызов dispose() во время незавершённого preload()/load() не проигрывает звук и не оставляет данных в кэше', async () => {
    let resolveFetch!: (value: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void
    const pendingFetch = new Promise<{ ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }>((resolve) => {
      resolveFetch = resolve
    })
    fetchMock.mockImplementation(() => pendingFetch)

    const preloadingSound = createNataskiumSound()
    preloadingSound.preload?.()
    preloadingSound.unlock()
    preloadingSound.dispose()
    resolveFetch({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })
    await flushPromises()

    expect(audio.decode).not.toHaveBeenCalled()
    preloadingSound.play('head')
    expect(audio.started).toHaveLength(0)

    fetchMock.mockImplementation(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }))
    let resolveDecode!: (value: Record<string, never>) => void
    const pendingDecode = new Promise<Record<string, never>>((resolve) => {
      resolveDecode = resolve
    })
    audio.decode.mockImplementation(() => pendingDecode)

    const decodingSound = createNataskiumSound()
    decodingSound.unlock()
    await flushPromises()
    decodingSound.dispose()
    resolveDecode({})
    await flushPromises()

    decodingSound.play('head')
    expect(audio.started).toHaveLength(0)
  })
})
