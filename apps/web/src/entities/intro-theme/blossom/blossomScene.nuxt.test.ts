import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../types'
import { motion } from './motion'
import BlossomScene from './BlossomScene.vue'

const { createTerrace, terrace, prepareBlossom, loadArt, hasGraphics } = vi.hoisted(() => ({
  createTerrace: vi.fn(),
  terrace: { resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() },
  prepareBlossom: vi.fn(),
  loadArt: vi.fn(),
  hasGraphics: vi.fn(),
}))
vi.mock('./terrace', () => ({ createTerrace }))
vi.mock('./geometry', () => ({ prepareBlossom }))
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
  const wrapper = await mountSuspended(BlossomScene, { props: { sound, active: false } })
  unmount = () => wrapper.unmount()
  const scene = wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void }
  const hasCanvas = () => wrapper.find('canvas').exists()
  return { wrapper, sound, scene, hasCanvas }
}

async function mountReady() {
  const mounted = await mountScene()
  await vi.waitFor(() => expect(createTerrace).toHaveBeenCalledOnce())
  await flushPromises()
  return mounted
}

async function mountPlaying() {
  const mounted = await mountReady()
  const played = mounted.scene.play()
  await vi.waitFor(() => expect(mounted.sound.playIntro).toHaveBeenCalledOnce())
  return { ...mounted, played }
}

describe('BlossomScene', () => {
  beforeEach(() => {
    reduceMotion(false)
    hasGraphics.mockReturnValue(true)
    prepareBlossom.mockResolvedValue({})
    loadArt.mockResolvedValue({})
    createTerrace.mockImplementation((view: HTMLCanvasElement) => ({ ...terrace, view }))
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
    expect(terrace.draw.mock.calls).toEqual([[0]])
    expect(wrapper.find('.blossom-scene__cover--away').exists()).toBe(true)
    expect(sound.playIntro).not.toHaveBeenCalled()
  })

  it('пока сцена не готова, обложка на месте', async () => {
    prepareBlossom.mockReturnValue(pending())
    const { wrapper } = await mountScene()
    await vi.waitFor(() => expect(prepareBlossom).toHaveBeenCalledOnce())
    expect(wrapper.find('.blossom-scene__cover').exists()).toBe(true)
    expect(wrapper.find('.blossom-scene__cover--away').exists()).toBe(false)
  })

  it('доиграв, освобождает видеокарту и оставляет неподвижный фон', async () => {
    const { wrapper, sound, scene, hasCanvas } = await mountReady()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    await vi.advanceTimersByTimeAsync(LONGER_THAN_INTRO_MS)
    await played
    expect(terrace.dispose).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.find('.blossom-scene__page').exists()).toBe(true)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('отдаёт экран карточке чуть раньше последнего кадра', async () => {
    const { wrapper, sound, scene } = await mountReady()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    const root = wrapper.get<HTMLElement>('.blossom-scene').element
    await vi.advanceTimersByTimeAsync((motion.duration - 0.7) * 1000)
    await played
    const left = Number(root.dataset.blossomEnd) - performance.now()
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThanOrEqual(750)
    expect(wrapper.emitted('clean')).toBeUndefined()
  })

  it.each([
    ['пропуск', ({ scene }: Awaited<ReturnType<typeof mountPlaying>>) => scene.skip()],
    ['вкладку скрыли', hideTab],
    ['видеокарта потеряна', ({ wrapper }: Awaited<ReturnType<typeof mountPlaying>>) => {
      wrapper.get('.blossom-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    }],
  ])('%s посреди интро: звук обрывается, ресурсы свободны', async (_, interrupt) => {
    const mounted = await mountPlaying()
    interrupt(mounted)
    await mounted.played
    await flushPromises()
    expect(mounted.sound.stop).toHaveBeenCalledOnce()
    expect(terrace.dispose).toHaveBeenCalledOnce()
    expect(mounted.hasCanvas()).toBe(false)
    expect(mounted.wrapper.get<HTMLElement>('.blossom-scene').element.dataset.blossomEnd).toBeUndefined()
    expect(mounted.wrapper.emitted('clean')).toHaveLength(1)
  })

  it('пропуск до готовности отменяет подготовку', async () => {
    prepareBlossom.mockReturnValue(pending())
    const { wrapper, scene } = await mountScene()
    await vi.waitFor(() => expect(prepareBlossom).toHaveBeenCalledOnce())
    scene.skip()
    expect((prepareBlossom.mock.lastCall![0] as AbortSignal).aborted).toBe(true)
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
    expect(prepareBlossom).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['предметы не рассчитаны', () => prepareBlossom.mockRejectedValue(new Error('нет воркера'))],
    ['картинки не загрузились', () => loadArt.mockRejectedValue(new Error('сеть'))],
    ['видеокарта не подошла', () => createTerrace.mockReturnValue(null)],
    ['шейдер не собрался', () => createTerrace.mockImplementation(() => { throw new Error('шейдер') })],
  ])('%s — задание начинается без интро', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('сцена готовится слишком долго — задание начинается без интро', async () => {
    prepareBlossom.mockReturnValue(pending())
    const { wrapper, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_LOADING_MS)
    await played
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('видеокарта потеряна на стартовом экране — обложка возвращается, «Начать» открывает задание', async () => {
    const { wrapper, sound, scene } = await mountReady()
    wrapper.get('.blossom-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    await flushPromises()
    expect(terrace.dispose).toHaveBeenCalledOnce()
    expect(wrapper.find('.blossom-scene__cover').exists()).toBe(true)
    expect(wrapper.find('.blossom-scene__cover--away').exists()).toBe(false)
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
    terrace.draw.mockImplementationOnce(() => { throw new Error('видеокарта') })
    expect(() => resize()).not.toThrow()
    await flushPromises()
    expect(terrace.dispose).toHaveBeenCalledOnce()
    expect(wrapper.find('.blossom-scene__cover').exists()).toBe(true)
    expect(wrapper.find('.blossom-scene__cover--away').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('уход посреди загрузки не создаёт сцену', async () => {
    let deliver: (mesh: unknown) => void = () => {}
    prepareBlossom.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const { wrapper, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(prepareBlossom).toHaveBeenCalledOnce())
    wrapper.unmount()
    await played
    deliver({})
    await flushPromises()
    expect(createTerrace).not.toHaveBeenCalled()
  })
})
