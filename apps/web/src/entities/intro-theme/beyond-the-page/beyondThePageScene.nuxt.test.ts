import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../types'
import BeyondThePageScene from './BeyondThePageScene.vue'
import { motion } from './motion'

const { createLibrary, library, loadArt, hasGraphics } = vi.hoisted(() => ({
  createLibrary: vi.fn(),
  library: { resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() },
  loadArt: vi.fn(),
  hasGraphics: vi.fn(),
}))
vi.mock('./library', () => ({ createLibrary }))
vi.mock('./art', () => ({ loadArt }))
vi.mock('../stage/device', () => ({ hasGraphics, isLightDevice: () => true }))

const LONGER_THAN_LOADING_MS = 6500
const LONGER_THAN_INTRO_MS = motion.duration * 1000 + 500
const pending = () => new Promise<never>(() => {})
let unmount: (() => void) | undefined

function createSound() {
  return { unlock: vi.fn(), play: vi.fn(), playIntro: vi.fn(), setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() } satisfies IntroSound
}

function reduceMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
}

function hideTab() {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
}

async function mountScene() {
  const sound = createSound()
  const wrapper = await mountSuspended(BeyondThePageScene, { props: { sound, active: false } })
  unmount = () => wrapper.unmount()
  const scene = wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void }
  const hasCanvas = () => wrapper.find('canvas').exists()
  return { wrapper, sound, scene, hasCanvas }
}

async function mountReady() {
  const mounted = await mountScene()
  await vi.waitFor(() => expect(createLibrary).toHaveBeenCalledOnce())
  await flushPromises()
  return mounted
}

async function mountPlaying() {
  const mounted = await mountReady()
  const played = mounted.scene.play()
  await vi.waitFor(() => expect(mounted.sound.playIntro).toHaveBeenCalledOnce())
  return { ...mounted, played }
}

describe('BeyondThePageScene', () => {
  beforeEach(() => {
    reduceMotion(false)
    hasGraphics.mockReturnValue(true)
    loadArt.mockResolvedValue({})
    createLibrary.mockImplementation((view: HTMLCanvasElement) => ({ ...library, view }))
  })

  afterEach(() => {
    unmount?.()
    unmount = undefined
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('готовая сцена рисует первый кадр, и обложка уходит ещё до «Начать»', async () => {
    const { wrapper, sound } = await mountReady()
    expect(library.draw.mock.calls).toEqual([[0]])
    expect(wrapper.find('.beyond-the-page-scene__cover--away').exists()).toBe(true)
    expect(sound.playIntro).not.toHaveBeenCalled()
  })

  it('пока сцена не готова, обложка на месте', async () => {
    loadArt.mockReturnValue(pending())
    const { wrapper } = await mountScene()
    await vi.waitFor(() => expect(loadArt).toHaveBeenCalledOnce())
    expect(wrapper.find('.beyond-the-page-scene__cover').exists()).toBe(true)
    expect(wrapper.find('.beyond-the-page-scene__cover--away').exists()).toBe(false)
  })

  it('доиграв, освобождает видеокарту и оставляет неподвижный фон', async () => {
    const { wrapper, sound, scene, hasCanvas } = await mountReady()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    await vi.advanceTimersByTimeAsync(LONGER_THAN_INTRO_MS)
    await played
    expect(library.dispose).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.find('.beyond-the-page-scene__letters').exists()).toBe(true)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('отдаёт экран карточке чуть раньше последнего кадра', async () => {
    const { wrapper, sound, scene } = await mountReady()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    const root = wrapper.get<HTMLElement>('.beyond-the-page-scene').element
    await vi.advanceTimersByTimeAsync((motion.duration - 0.7) * 1000)
    await played
    const left = Number(root.dataset.beyondThePageEnd) - performance.now()
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThanOrEqual(750)
    expect(wrapper.emitted('clean')).toBeUndefined()
  })

  it.each([
    ['пропуск', ({ scene }: Awaited<ReturnType<typeof mountPlaying>>) => scene.skip()],
    ['вкладку скрыли', hideTab],
    ['видеокарта потеряна', ({ wrapper }: Awaited<ReturnType<typeof mountPlaying>>) => {
      wrapper.get('.beyond-the-page-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    }],
  ])('%s посреди интро: звук обрывается, ресурсы свободны', async (_, interrupt) => {
    const mounted = await mountPlaying()
    interrupt(mounted)
    await mounted.played
    await flushPromises()
    expect(mounted.sound.stop).toHaveBeenCalledOnce()
    expect(library.dispose).toHaveBeenCalledOnce()
    expect(mounted.hasCanvas()).toBe(false)
    expect(mounted.wrapper.get<HTMLElement>('.beyond-the-page-scene').element.dataset.beyondThePageEnd).toBeUndefined()
    expect(mounted.wrapper.emitted('clean')).toHaveLength(1)
  })

  it('пропуск до готовности отменяет подготовку', async () => {
    loadArt.mockReturnValue(pending())
    const { wrapper, scene } = await mountScene()
    await vi.waitFor(() => expect(loadArt).toHaveBeenCalledOnce())
    scene.skip()
    expect((loadArt.mock.lastCall![0] as AbortSignal).aborted).toBe(true)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['reduced motion', () => reduceMotion(true)],
    ['нет видеокарты', () => hasGraphics.mockReturnValue(false)],
  ])('%s: задание сразу, сцена не готовится', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene, hasCanvas } = await mountScene()
    await scene.play()
    await flushPromises()
    expect(loadArt).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['картинки или буквы не загрузились', () => loadArt.mockRejectedValue(new Error('сеть'))],
    ['видеокарта не подошла', () => createLibrary.mockReturnValue(null)],
    ['шейдер не собрался', () => createLibrary.mockImplementation(() => { throw new Error('шейдер') })],
  ])('%s — задание начинается без интро', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('сцена готовится слишком долго — задание начинается без интро', async () => {
    loadArt.mockReturnValue(pending())
    const { wrapper, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_LOADING_MS)
    await played
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('видеокарта потеряна на стартовом экране — обложка возвращается, «Начать» открывает задание', async () => {
    const { wrapper, sound, scene } = await mountReady()
    wrapper.get('.beyond-the-page-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    await flushPromises()
    expect(library.dispose).toHaveBeenCalledOnce()
    expect(wrapper.find('.beyond-the-page-scene__cover').exists()).toBe(true)
    expect(wrapper.find('.beyond-the-page-scene__cover--away').exists()).toBe(false)
    expect(wrapper.emitted('clean')).toBeUndefined()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('ошибка отрисовки при смене размера на стартовом экране — обложка возвращается', async () => {
    let resize: () => void = () => {}
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback }
      observe() {}
      disconnect() {}
    })
    const { wrapper } = await mountReady()
    library.draw.mockImplementationOnce(() => { throw new Error('видеокарта') })
    expect(() => resize()).not.toThrow()
    await flushPromises()
    expect(library.dispose).toHaveBeenCalledOnce()
    expect(wrapper.find('.beyond-the-page-scene__cover').exists()).toBe(true)
    expect(wrapper.find('.beyond-the-page-scene__cover--away').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('уход посреди загрузки не создаёт сцену', async () => {
    let deliver: (mesh: unknown) => void = () => {}
    loadArt.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const { wrapper, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(loadArt).toHaveBeenCalledOnce())
    wrapper.unmount()
    await played
    deliver({})
    await flushPromises()
    expect(createLibrary).not.toHaveBeenCalled()
  })
})
