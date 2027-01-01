import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../../types'
import { DURATION } from './timing'
import GrainsScene from './GrainsScene.vue'

const { createStage, prepareRoutes, setRoute, render, dispose } = vi.hoisted(() => ({
  createStage: vi.fn(), prepareRoutes: vi.fn(), setRoute: vi.fn(), render: vi.fn(), dispose: vi.fn(),
}))
vi.mock('./stage', () => ({ createStage, LANDSCAPE: 'landscape', PORTRAIT: 'portrait' }))
vi.mock('./prepare', async (original) => ({ ...await original<typeof import('./prepare')>(), deviceTier: () => 'mobile', prepareRoutes }))

const LONGER_THAN_LOADING_MS = 6500
const LONGER_THAN_INTRO_MS = DURATION * 1000 + 500
const pending = () => new Promise<ArrayBuffer>(() => {})

function createSound() {
  return { unlock: vi.fn(), play: vi.fn(), playIntro: vi.fn(), setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() } satisfies IntroSound
}

function reduceMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
}

function supportWebGL2(isSupported: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((isSupported ? { getExtension: () => null } : null) as never)
}

async function mountScene() {
  const sound = createSound()
  const wrapper = await mountSuspended(GrainsScene, { props: { sound, active: false } })
  return { wrapper, sound, scene: wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void } }
}

describe('GrainsScene', () => {
  beforeEach(() => {
    reduceMotion(false)
    supportWebGL2(true)
    HTMLImageElement.prototype.decode = vi.fn().mockResolvedValue(undefined)
    prepareRoutes.mockReturnValue([Promise.resolve(new ArrayBuffer(8)), pending(), pending()])
    createStage.mockReturnValue({ setRoute, render, dispose, resize: vi.fn(), wait: vi.fn() })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('начинает, когда готов первый маршрут, остальные получает по ходу', async () => {
    let deliver: (route: ArrayBuffer) => void = () => {}
    prepareRoutes.mockReturnValue([Promise.resolve(new ArrayBuffer(8)), new Promise((resolve) => { deliver = resolve }), pending()])
    const { sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(setRoute.mock.calls.map(([index]) => index)).toEqual([0])

    deliver(new ArrayBuffer(16))
    await flushPromises()
    expect(setRoute.mock.calls.map(([index]) => index)).toEqual([0, 1])
    scene.skip()
    await played
  })

  it('при старте не проверяет WebGL2 снова, если сцена уже подготовлена', async () => {
    const { sound, scene } = await mountScene()
    await vi.waitFor(() => expect(createStage).toHaveBeenCalledOnce())
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(vi.mocked(HTMLCanvasElement.prototype.getContext).mock.calls.filter(([kind]) => kind === 'webgl2')).toHaveLength(1)
    scene.skip()
    await played
  })

  it.each([
    ['контекст временно недоступен', null],
    ['временный контекст уже потерян', { isContextLost: () => true, getExtension: () => null }],
  ])('%s: при «Начать» повторная проба может восстановить интро', async (_name, firstContext) => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce(firstContext as never)
    const { sound, scene } = await mountScene()
    await flushPromises()
    expect(prepareRoutes).not.toHaveBeenCalled()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(prepareRoutes).toHaveBeenCalledOnce()
    expect(vi.mocked(HTMLCanvasElement.prototype.getContext).mock.calls.filter(([kind]) => kind === 'webgl2')).toHaveLength(2)
    scene.skip()
    await played
  })

  it('потеря контекста при подготовке не запускает два построения и повторную пробу', async () => {
    let deliver: (route: ArrayBuffer) => void = () => {}
    prepareRoutes.mockReturnValue([new Promise((resolve) => { deliver = resolve }), pending(), pending()])
    const { wrapper, sound, scene } = await mountScene()
    await vi.waitFor(() => expect(prepareRoutes).toHaveBeenCalledOnce())
    const old = wrapper.get('canvas').element
    old.dispatchEvent(new Event('webglcontextlost'))
    await flushPromises()
    expect(wrapper.get('canvas').element).not.toBe(old)
    const played = scene.play()
    deliver(new ArrayBuffer(8))
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    expect(createStage).toHaveBeenCalledExactlyOnceWith(wrapper.get('canvas').element, expect.anything(), expect.anything(), 'mobile')
    expect(prepareRoutes).toHaveBeenCalledOnce()
    expect(vi.mocked(HTMLCanvasElement.prototype.getContext).mock.calls.filter(([kind]) => kind === 'webgl2')).toHaveLength(1)
    scene.skip()
    await played
  })

  it('пропуск освобождает видеокарту, обрывает звук и отменяет расчёт', async () => {
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    scene.skip()
    await played
    await flushPromises()

    expect(dispose).toHaveBeenCalledOnce()
    expect(sound.stop).toHaveBeenCalledOnce()
    expect((prepareRoutes.mock.lastCall![1] as AbortSignal).aborted).toBe(true)
    expect(wrapper.emitted('clean')).toHaveLength(1)
    expect(wrapper.find('canvas').exists()).toBe(false)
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

  it.each([
    ['reduced motion', () => reduceMotion(true)],
    ['браузер без WebGL2', () => supportWebGL2(false)],
  ])('%s: задание сразу, песок не считается', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(prepareRoutes).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['расчёт не удался', () => prepareRoutes.mockReturnValue([Promise.reject(new Error('нет воркера'))])],
    ['видеокарта не подошла', () => createStage.mockReturnValue(null)],
    ['шейдер не собрался', () => createStage.mockImplementation(() => { throw new Error('шейдер') })],
  ])('%s — задание начинается без интро', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('сообщает появлению карточки, когда закончится интро', async () => {
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    const canvas = wrapper.get<HTMLCanvasElement>('.sands-of-time-scene__canvas').element
    const left = Number(canvas.dataset.sandsEnd) - performance.now()
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThanOrEqual(DURATION * 1000)
    scene.skip()
    await played
  })

  it('уход со страницы посреди загрузки отменяет расчёт и не запускает интро', async () => {
    let deliver: (route: ArrayBuffer) => void = () => {}
    prepareRoutes.mockReturnValue([new Promise((resolve) => { deliver = resolve }), pending(), pending()])
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(prepareRoutes).toHaveBeenCalledOnce())
    wrapper.unmount()
    await played
    deliver(new ArrayBuffer(8))
    await flushPromises()
    expect((prepareRoutes.mock.lastCall![1] as AbortSignal).aborted).toBe(true)
    expect(createStage).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
  })

  it.each([
    ['видеокарта потеряна', (canvas: Element) => canvas.dispatchEvent(new Event('webglcontextlost'))],
    ['вкладку скрыли', () => {
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
    }],
  ])('%s — интро заканчивается, ресурсы свободны', async (_, interrupt) => {
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    interrupt(wrapper.get('canvas').element)
    await played
    expect(dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('песок считается слишком долго — задание начинается без интро', async () => {
    prepareRoutes.mockReturnValue([pending(), pending(), pending()])
    const { wrapper, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_LOADING_MS)
    await played
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })
})
