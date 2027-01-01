import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../types'
import CrystallizationScene from './CrystallizationScene.vue'
import { DURATION, HANDOFF_SECONDS } from './timing'

const { createRenderer, loadPictures, draw, dispose, warmUp, reduceQuality } = vi.hoisted(() => ({
  createRenderer: vi.fn(), loadPictures: vi.fn(), draw: vi.fn(), dispose: vi.fn(), warmUp: vi.fn(), reduceQuality: vi.fn(),
}))
vi.mock('./renderer', () => ({ DURATION, HANDOFF_SECONDS, deviceTier: () => 'mobile', createRenderer, loadPictures }))

const LONGER_THAN_LOADING_MS = 5000
const LONGER_THAN_INTRO_MS = DURATION * 1000 + 500

function createSound() {
  return { unlock: vi.fn(), play: vi.fn(), playIntro: vi.fn(), setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() } satisfies IntroSound
}

function reduceMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
}

function supportWebGL2(isSupported: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((isSupported ? { getExtension: () => null, getParameter: () => 'Apple GPU' } : null) as never)
}

async function mountScene(sound = createSound()) {
  const wrapper = await mountSuspended(CrystallizationScene, { props: { sound, active: false } })
  return { wrapper, sound, scene: wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void } }
}

describe('CrystallizationScene', () => {
  beforeEach(() => {
    reduceMotion(false)
    supportWebGL2(true)
    loadPictures.mockResolvedValue({})
    reduceQuality.mockReturnValue(true)
    warmUp.mockResolvedValue(true)
    createRenderer.mockResolvedValue({ draw, dispose, warmUp, resize: vi.fn(), reduceQuality, tier: 'mobile' })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('шейдеры прогреты до старта звука; пропуск сразу освобождает видеокарту и обрывает звук', async () => {
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(warmUp.mock.invocationCallOrder[0]!).toBeLessThan(sound.playIntro.mock.invocationCallOrder[0]!)

    scene.skip()
    await played
    await flushPromises()

    expect(dispose).toHaveBeenCalledOnce()
    expect(sound.stop).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
    expect(wrapper.find('canvas').exists()).toBe(false)
    wrapper.unmount()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('доиграв, освобождает ресурсы сама', async () => {
    const { wrapper, sound, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    await vi.advanceTimersByTimeAsync(LONGER_THAN_INTRO_MS)
    await played
    expect(dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('при reduced motion ничего не загружает и не рисует', async () => {
    reduceMotion(true)
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(loadPictures).not.toHaveBeenCalled()
    expect(createRenderer).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('без WebGL2 задание начинается сразу', async () => {
    supportWebGL2(false)
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(loadPictures).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('видеокарта отобрала контекст — задание начинается', async () => {
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    await wrapper.find('canvas').trigger('webglcontextlost')
    await played
    expect(dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['картинки не загрузились', () => loadPictures.mockRejectedValue(new Error('network'))],
    ['сцена не создалась', () => createRenderer.mockResolvedValue(null)],
    ['устройство не тянет сцену', () => warmUp.mockResolvedValue(false)],
    ['шейдер не собрался', () => createRenderer.mockRejectedValue(new Error('shader'))],
  ])('%s — задание начинается сразу', async (_, breakScene) => {
    breakScene()
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('картинки грузятся слишком долго — задание не ждёт', async () => {
    loadPictures.mockReturnValue(new Promise(() => {}))
    const { wrapper, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_LOADING_MS)
    await played
    expect(createRenderer).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('пропуск во время пробных кадров не запускает интро', async () => {
    let deliver: (isFast: boolean) => void = () => {}
    warmUp.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const { sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(warmUp).toHaveBeenCalledOnce())

    scene.skip()
    await played
    deliver(true)
    await flushPromises()

    expect(dispose).toHaveBeenCalledOnce()
    expect(sound.playIntro).not.toHaveBeenCalled()
  })

  it('пропуск, пока собираются шейдеры, отменяет сборку и освобождает готовую сцену', async () => {
    let deliver: (renderer: unknown) => void = () => {}
    createRenderer.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const { sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(createRenderer).toHaveBeenCalledOnce())

    scene.skip()
    await played
    expect((createRenderer.mock.lastCall![3] as AbortSignal).aborted).toBe(true)
    deliver({ draw, dispose, warmUp, resize: vi.fn(), reduceQuality, tier: 'mobile' })
    await flushPromises()

    expect(dispose).toHaveBeenCalledOnce()
    expect(sound.playIntro).not.toHaveBeenCalled()
  })
})
