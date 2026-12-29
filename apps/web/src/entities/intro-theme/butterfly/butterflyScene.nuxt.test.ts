import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../types'
import ButterflyScene from './ButterflyScene.vue'
import { motion } from './motion'

const { createFilm, film, prepareRoom, loadArt, createReactions, reactions } = vi.hoisted(() => ({
  createFilm: vi.fn(),
  film: { resize: vi.fn(), draw: vi.fn(), drawPage: vi.fn(), dispose: vi.fn() },
  prepareRoom: vi.fn(),
  loadArt: vi.fn(),
  createReactions: vi.fn(),
  reactions: { prepare: vi.fn(), land: vi.fn(), answer: vi.fn(), finish: vi.fn(), reset: vi.fn(), resize: vi.fn(), dispose: vi.fn() },
}))
vi.mock('./film', () => ({ createFilm }))
vi.mock('./room', () => ({ prepareRoom }))
vi.mock('./art', () => ({ loadArt }))
vi.mock('./reactions', () => ({ createReactions }))

const LONGER_THAN_LOADING_MS = 6500
const LONGER_THAN_INTRO_MS = motion.duration * 1000 + 500
let unmount: (() => void) | undefined
const pending = () => new Promise<never>(() => {})

function createSound() {
  return { unlock: vi.fn(), play: vi.fn(), playIntro: vi.fn(), setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() } satisfies IntroSound
}

function reduceMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
}

const loseContext = vi.fn()

function supportWebGL2(isSupported: boolean, renderer = 'Apple GPU') {
  const getExtension = (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : null
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((isSupported ? { getExtension, getParameter: () => renderer } : null) as never)
}

async function mountScene() {
  const sound = createSound()
  const wrapper = await mountSuspended(ButterflyScene, { props: { sound, active: false, finished: false } })
  unmount = () => wrapper.unmount()
  const scene = wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void; answer: () => void }
  const hasCanvas = () => wrapper.find('.butterfly-scene__canvas').exists()
  return { wrapper, sound, scene, hasCanvas }
}

async function mountReady() {
  const mounted = await mountScene()
  await vi.waitFor(() => expect(createFilm).toHaveBeenCalledOnce())
  await flushPromises()
  return mounted
}

async function mountPlaying() {
  const mounted = await mountReady()
  const played = mounted.scene.play()
  await vi.waitFor(() => expect(mounted.sound.playIntro).toHaveBeenCalledOnce())
  return { ...mounted, played }
}

async function mountLive() {
  const mounted = await mountReady()
  mounted.scene.skip()
  await flushPromises()
  return mounted
}

describe('ButterflyScene', () => {
  beforeEach(() => {
    reduceMotion(false)
    supportWebGL2(true)
    prepareRoom.mockResolvedValue({ vertices: new Float32Array(), groups: [] })
    loadArt.mockResolvedValue({ sprites: new Image() })
    createFilm.mockImplementation((view: HTMLCanvasElement) => ({ ...film, view }))
    createReactions.mockReturnValue(reactions)
  })

  afterEach(() => {
    unmount?.()
    unmount = undefined
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('готовится, пока открыт стартовый экран', async () => {
    const { sound, hasCanvas } = await mountReady()
    expect(loseContext, 'пробный контекст освобождён').toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(true)
    expect(sound.playIntro).not.toHaveBeenCalled()
  })

  it('бабочки готовы заранее, но до конца интро не оживают', async () => {
    const { scene, played } = await mountPlaying()
    expect(createReactions).toHaveBeenCalledOnce()
    expect(reactions.prepare).toHaveBeenCalledOnce()
    expect(reactions.land).not.toHaveBeenCalled()
    scene.skip()
    await played
    expect(reactions.land).toHaveBeenCalledOnce()
  })

  it('слой крыльев не создан — сцена освобождена, задание без интро', async () => {
    createReactions.mockImplementation(() => { throw new Error('шейдер') })
    const { wrapper, scene } = await mountScene()
    await scene.play()
    expect(film.dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('доиграв, оставляет холст фоном игры', async () => {
    const { wrapper, sound, scene, hasCanvas } = await mountReady()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    await vi.advanceTimersByTimeAsync(LONGER_THAN_INTRO_MS)
    await played
    expect(reactions.land).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(true)
    expect(film.dispose).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('отдаёт экран карточке чуть раньше последнего кадра', async () => {
    const { wrapper, sound, scene } = await mountReady()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.waitFor(() => expect(sound.playIntro).toHaveBeenCalledOnce())
    const canvas = wrapper.get<HTMLCanvasElement>('.butterfly-scene__canvas').element
    await vi.advanceTimersByTimeAsync((motion.duration - 0.7) * 1000)
    await played
    const left = Number(canvas.dataset.butterflyEnd) - performance.now()
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThanOrEqual(750)
    expect(wrapper.emitted('clean')).toBeUndefined()
  })

  it('пропуск посреди полёта: звук обрывается, бабочки уже на странице', async () => {
    const { sound, scene, played, hasCanvas } = await mountPlaying()
    scene.skip()
    await played
    await flushPromises()
    expect(sound.stop).toHaveBeenCalledOnce()
    expect(reactions.land).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(true)
  })

  it('пропуск на стартовом экране показывает готовую сцену', async () => {
    const { wrapper, sound, hasCanvas } = await mountLive()
    expect(reactions.land).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(true)
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('пропуск до готовности: снимок страницы, подготовка отменена', async () => {
    prepareRoom.mockReturnValue(pending())
    const { wrapper, scene, hasCanvas } = await mountScene()
    await vi.waitFor(() => expect(prepareRoom).toHaveBeenCalledOnce())
    scene.skip()
    await flushPromises()
    expect((prepareRoom.mock.lastCall![0] as AbortSignal).aborted).toBe(true)
    expect(hasCanvas()).toBe(false)
    expect(wrapper.find('.butterfly-scene__page').exists()).toBe(true)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['reduced motion', () => reduceMotion(true)],
    ['браузер без WebGL2', () => supportWebGL2(false)],
    ['компьютер без видеокарты', () => supportWebGL2(true, 'Microsoft Basic Render Driver')],
  ])('%s: задание сразу, сцена не готовится', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene, hasCanvas } = await mountScene()
    await scene.play()
    await flushPromises()
    expect(prepareRoom).not.toHaveBeenCalled()
    expect(loadArt).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it.each([
    ['класс не рассчитан', () => prepareRoom.mockRejectedValue(new Error('нет воркера'))],
    ['картинки не загрузились', () => loadArt.mockRejectedValue(new Error('сеть'))],
    ['видеокарта не подошла', () => createFilm.mockReturnValue(null)],
    ['шейдер не собрался', () => createFilm.mockImplementation(() => { throw new Error('шейдер') })],
  ])('%s — задание начинается без интро', async (_, arrange) => {
    arrange()
    const { wrapper, sound, scene, hasCanvas } = await mountScene()
    await scene.play()
    await flushPromises()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('сцена готовится слишком долго — задание начинается без интро', async () => {
    prepareRoom.mockReturnValue(pending())
    const { wrapper, scene } = await mountScene()
    vi.useFakeTimers()
    const played = scene.play()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_LOADING_MS)
    await played
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('видеокарта потеряна во время интро — снимок, ресурсы свободны', async () => {
    const { wrapper, played, hasCanvas } = await mountPlaying()
    wrapper.get('.butterfly-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    await played
    await flushPromises()
    expect(film.dispose).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('видеокарта потеряна во время игры — снимок без второго clean', async () => {
    const { wrapper, hasCanvas } = await mountLive()
    wrapper.get('.butterfly-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    await flushPromises()
    expect(reactions.dispose).toHaveBeenCalledOnce()
    expect(film.dispose).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(false)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('видеокарта потеряна на стартовом экране — обложка остаётся, «Начать» открывает задание', async () => {
    const { wrapper, sound, scene } = await mountReady()
    wrapper.get('.butterfly-scene__canvas').element.dispatchEvent(new Event('webglcontextlost'))
    await flushPromises()
    expect(wrapper.find('.butterfly-scene__cover').exists()).toBe(true)
    expect(reactions.dispose).toHaveBeenCalledOnce()
    expect(film.dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toBeUndefined()
    await scene.play()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('отрисовка сломалась во время интро — снимок, а не живая страница', async () => {
    const { wrapper, sound, scene, hasCanvas } = await mountReady()
    film.draw.mockImplementation((seconds: number) => { if (seconds > 0) throw new Error('нет видеокарты') })
    try {
      await scene.play()
      await vi.waitFor(() => expect(hasCanvas()).toBe(false))
    } finally {
      film.draw.mockReset()
    }
    expect(sound.stop).toHaveBeenCalledOnce()
    expect(reactions.land).not.toHaveBeenCalled()
    expect(film.dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('вкладку скрыли во время интро — игра начинается с готовой страницы', async () => {
    const { wrapper, played, hasCanvas } = await mountPlaying()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await played
    await flushPromises()
    expect(reactions.land).toHaveBeenCalledOnce()
    expect(hasCanvas()).toBe(true)
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('передаёт бабочкам ответ, конец задания и новое прохождение', async () => {
    const { wrapper, scene } = await mountLive()
    scene.answer()
    expect(reactions.answer).toHaveBeenCalledOnce()
    await wrapper.setProps({ finished: true })
    expect(reactions.finish).toHaveBeenCalledOnce()
    await wrapper.setProps({ finished: false })
    expect(reactions.reset).toHaveBeenCalledOnce()
  })

  it('взлёт звучит один раз за прохождение, новое прохождение обрывает звук', async () => {
    const { wrapper, sound } = await mountLive()
    await wrapper.setProps({ finished: true })
    await wrapper.setProps({ active: true })
    expect(sound.play.mock.calls).toEqual([['butterflyLaunch']])
    expect(sound.stop).not.toHaveBeenCalled()

    await wrapper.setProps({ finished: false })
    expect(sound.stop).toHaveBeenCalledOnce()
    await wrapper.setProps({ finished: true })
    expect(sound.play).toHaveBeenCalledTimes(2)
  })

  it('на снимке страницы взлёта нет — тишина', async () => {
    supportWebGL2(false)
    const { wrapper, sound, scene } = await mountScene()
    await scene.play()
    await wrapper.setProps({ finished: true })
    await wrapper.setProps({ finished: false })
    expect(sound.play).not.toHaveBeenCalled()
    expect(sound.stop).not.toHaveBeenCalled()
  })

  it.each([
    ['движение отключено', () => reduceMotion(true)],
    ['вкладка скрыта', () => vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)],
  ])('%s — взлёт без звука', async (_, arrange) => {
    const { wrapper, sound } = await mountLive()
    arrange()
    await wrapper.setProps({ finished: true })
    expect(reactions.finish).toHaveBeenCalledOnce()
    expect(sound.play).not.toHaveBeenCalled()
  })

  it('правила, открытые во время игры, сцену не трогают', async () => {
    const { wrapper, hasCanvas } = await mountLive()
    await wrapper.setProps({ active: true })
    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })
    expect(hasCanvas()).toBe(true)
    expect(reactions.land).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('уход со страницы освобождает бабочек и видеокарту', async () => {
    const { wrapper } = await mountLive()
    wrapper.unmount()
    expect(reactions.dispose).toHaveBeenCalledOnce()
    expect(film.dispose).toHaveBeenCalledOnce()
  })

  it('уход посреди загрузки не создаёт сцену', async () => {
    let deliver: (room: unknown) => void = () => {}
    prepareRoom.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const { wrapper, sound, scene } = await mountScene()
    const played = scene.play()
    await vi.waitFor(() => expect(prepareRoom).toHaveBeenCalledOnce())
    wrapper.unmount()
    await played
    deliver({ vertices: new Float32Array(), groups: [] })
    await flushPromises()
    expect(createFilm).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
  })
})
