import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../types'
import SandsOfTimeScene from './SandsOfTimeScene.vue'

const { createRenderer, draw, dispose, prepareGrains, refineGrains, refine } = vi.hoisted(() => {
  const draw = vi.fn()
  const dispose = vi.fn()
  return { draw, dispose, createRenderer: vi.fn(), prepareGrains: vi.fn(), refineGrains: vi.fn(), refine: vi.fn() }
})
vi.mock('./renderer', () => ({ DURATION: 7.8, HANDOFF_SECONDS: 7.05, deviceTier: () => 'mobile', createRenderer, prepareGrains, refineGrains }))

const LONGER_THAN_LOADING_MS = 5000
const LONGER_THAN_INTRO_MS = 8000

function createSound() {
  return { unlock: vi.fn(), play: vi.fn(), playIntro: vi.fn(), setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() } satisfies IntroSound
}

function reduceMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
}

async function mountScene(sound = createSound(), active = false) {
  const wrapper = await mountSuspended(SandsOfTimeScene, { props: { sound, active } })
  return { wrapper, sound, scene: wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void } }
}

describe('SandsOfTimeScene', () => {
  beforeEach(() => {
    reduceMotion(false)
    prepareGrains.mockResolvedValue({})
    refineGrains.mockResolvedValue(null)
    createRenderer.mockReturnValue({ draw, dispose, resize: vi.fn(), reduceQuality: vi.fn(), refine })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('играет со звуком; пропуск сразу освобождает видеокарту и обрывает звук', async () => {
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(wrapper.find('canvas').exists()).toBe(true)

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

  it('при reduced motion ничего не считает и не рисует', async () => {
    reduceMotion(true)
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(prepareGrains).not.toHaveBeenCalled()
    expect(createRenderer).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('без WebGL задание начинается сразу', async () => {
    createRenderer.mockReturnValue(null)
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('песок не посчитался вовремя — задание не ждёт', async () => {
    prepareGrains.mockReturnValue(new Promise(() => {}))
    const { wrapper, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_LOADING_MS)
    await played
    expect(createRenderer).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('начинает с черновика и подменяет его мелким песком, а после пропуска расчёт отменён', async () => {
    const [draft, fine] = [{ count: 1 }, { count: 2 }]
    let deliver: (baked: unknown) => void = () => {}
    prepareGrains.mockResolvedValue(draft)
    refineGrains.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const { scene, sound } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(createRenderer.mock.calls[0]![1]).toBe(draft)

    deliver(fine)
    await flushPromises()
    expect(refine).toHaveBeenCalledExactlyOnceWith(fine)

    scene.skip()
    await played
    expect((refineGrains.mock.lastCall![2] as AbortSignal).aborted).toBe(true)
  })

  it('экран повернули до старта — песок считается заново, прежний расчёт отменён', async () => {
    const { wrapper, sound, scene } = await mountScene()
    await vi.waitFor(() => expect(prepareGrains).toHaveBeenCalledOnce())
    Object.defineProperties(wrapper.element, { clientWidth: { value: 844 }, clientHeight: { value: 390 } })

    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())

    expect(prepareGrains).toHaveBeenCalledTimes(2)
    expect(prepareGrains.mock.calls[1]![0]).toBeCloseTo(844 / 390)
    expect((prepareGrains.mock.calls[0]![1] as AbortSignal).aborted).toBe(true)
    scene.skip()
    await played
  })

  it('уход со страницы отменяет расчёт', async () => {
    prepareGrains.mockReturnValue(new Promise(() => {}))
    const { wrapper } = await mountScene()
    await vi.waitFor(() => expect(prepareGrains).toHaveBeenCalledOnce())
    const signal = prepareGrains.mock.calls[0]![1] as AbortSignal
    expect(signal.aborted).toBe(false)
    wrapper.unmount()
    expect(signal.aborted).toBe(true)
  })
})
