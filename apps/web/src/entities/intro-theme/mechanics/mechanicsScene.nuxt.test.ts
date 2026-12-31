import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { createQuestionSwap } from '../entrance'
import MechanicsScene from './MechanicsScene.vue'
import type { MechanicsState } from './motion'

const { frames, renderer, createRenderer } = vi.hoisted(() => {
  const frames: { state: MechanicsState; settled: boolean }[] = []
  const renderer = {
    ready: Promise.resolve(),
    renderMoving: (_time: number, state: MechanicsState) => frames.push({ state, settled: false }),
    renderSettled: (state: MechanicsState) => frames.push({ state, settled: true }),
    resize: () => {},
    lowerQuality: () => {},
    dispose: vi.fn(),
  }
  return { frames, renderer, createRenderer: vi.fn<() => typeof renderer | null>(() => renderer) }
})
vi.mock('./renderer', async () => ({
  ...(await vi.importActual<typeof import('./motion')>('./motion')),
  createMechanicsRenderer: createRenderer,
}))

const FRAME_MS = 16
// Лампа и крайние шары за один кадр сдвигаются не больше чем на столько
const MAX_FRAME_STEP = 0.2

function mockReducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: () => {}, removeEventListener: () => {} }))
}

const lastFrame = () => frames.at(-1)!
const isOnButton = ({ bobs }: MechanicsState) => bobs[0]! < -0.3 && Math.abs(bobs.at(-1)!) < 0.01
const isOnMagnet = ({ bobs }: MechanicsState) => bobs.at(-1)! > 0.3 && Math.abs(bobs[0]!) < 0.01

async function mountPlaying(active = true) {
  const sound = { play: vi.fn(), stop: vi.fn(), unlock: vi.fn(), setMuted: vi.fn(), dispose: vi.fn() }
  const wrapper = await mountSuspended(MechanicsScene, { props: { active, sound } })
  await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0))
  return { sound, wrapper, scene: wrapper.vm as unknown as { advance: () => void; play: () => Promise<void>; skip: () => void } }
}

describe('«Механика»: ход маятника при смене вопроса', () => {
  beforeEach(() => {
    frames.length = 0
    renderer.dispose.mockClear()
    renderer.ready = Promise.resolve()
    createRenderer.mockReset().mockReturnValue(renderer)
    mockReducedMotion(false)
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('каждая смена переводит маятник в другое положение, затем кадры не рисуются', async () => {
    const { scene, sound, wrapper } = await mountPlaying()
    expect(isOnButton(lastFrame().state)).toBe(true)

    scene.advance()
    vi.advanceTimersByTime(2500)
    expect(lastFrame().settled).toBe(true)
    expect(isOnMagnet(lastFrame().state)).toBe(true)
    expect(sound.play.mock.calls.flat()).toEqual(['mechanicsRelease', 'mechanicsStrikeSoft', 'mechanicsCatch'])

    const count = frames.length
    vi.advanceTimersByTime(2000)
    expect(frames).toHaveLength(count)

    scene.advance()
    vi.advanceTimersByTime(2500)
    expect(isOnButton(lastFrame().state)).toBe(true)
    wrapper.unmount()
  })

  it.each([[2, isOnButton], [3, isOnMagnet], [5, isOnMagnet]])('%i быстрых переключений: без скачков, итог по чётности', async (count, isExpected) => {
    const { scene, wrapper } = await mountPlaying()
    frames.length = 0
    for (let index = 0; index < count; index++) {
      scene.advance()
      vi.advanceTimersByTime(FRAME_MS * 12)
    }
    vi.advanceTimersByTime(6000)
    expect(lastFrame().settled).toBe(true)
    expect(isExpected(lastFrame().state)).toBe(true)
    frames.slice(1).forEach(({ state }, index) => {
      const previous = frames[index]!.state
      state.bobs.forEach((angle, bob) => expect(Math.abs(angle - previous.bobs[bob]!)).toBeLessThan(MAX_FRAME_STEP))
      expect(Math.abs(state.lamp - previous.lamp)).toBeLessThan(MAX_FRAME_STEP)
    })
    wrapper.unmount()
  })

  it('во время отъезда камеры после интро ход ждёт его конца', async () => {
    const { scene, wrapper } = await mountPlaying()
    const done = scene.play()
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
    vi.advanceTimersByTime(7500)
    await done
    scene.advance()
    vi.advanceTimersByTime(500)
    expect(isOnButton(lastFrame().state)).toBe(true)
    vi.advanceTimersByTime(4000)
    expect(isOnMagnet(lastFrame().state)).toBe(true)
    expect(lastFrame().settled).toBe(true)
    wrapper.unmount()
  })

  it.each([[60, 2], [120, 4]])('экран %i Гц: сцена рисуется каждый %i-й кадр без сбоев шага', async (rate, step) => {
    const { scene, wrapper } = await mountPlaying()
    let callback: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
      callback = next
      return 1
    })
    const start = performance.now()
    scene.advance()
    const drawn: number[] = []
    for (let index = 1; index <= rate; index++) {
      frames.length = 0
      const jitter = 0.4 * Math.sin(index * 7)
      callback!(start + (index * 1000) / rate + jitter)
      if (frames.length > 0) drawn.push(index)
    }
    drawn.slice(1).forEach((index, position) => expect(index - drawn[position]!).toBe(step))
    expect(drawn.length).toBeGreaterThanOrEqual(29)
    wrapper.unmount()
  })

  it('скрытая вкладка: сразу новое положение, без движения и звука', async () => {
    const { scene, sound, wrapper } = await mountPlaying()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    frames.length = 0
    scene.advance()
    expect(frames).toHaveLength(1)
    expect(isOnMagnet(lastFrame().state)).toBe(true)
    expect(sound.play).not.toHaveBeenCalled()
    hidden.mockRestore()
    wrapper.unmount()
  })

  it('reduced motion: сцены нет, смена вопроса её не двигает', async () => {
    mockReducedMotion(true)
    const wrapper = await mountSuspended(MechanicsScene, { props: { active: true } })
    ;(wrapper.vm as unknown as { advance: () => void }).advance()
    expect(frames).toHaveLength(0)
    const advance = vi.fn()
    await createQuestionSwap('mechanics', true, null, { stage: document.body, advance }).enter({ card: document.createElement('div'), items: [] })
    expect(advance).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('новый вопрос не ждёт маятник', async () => {
    const advance = vi.fn()
    const card = document.createElement('div')
    await createQuestionSwap('mechanics', false, null, { stage: document.body, advance }).enter({ card, items: [] })
    expect(advance).toHaveBeenCalledOnce()
    expect(card.inert).toBeFalsy()
  })
})

describe('«Механика»: игра не ждёт сцену, когда что-то пошло не так', () => {
  beforeEach(() => {
    frames.length = 0
    renderer.dispose.mockClear()
    renderer.ready = Promise.resolve()
    createRenderer.mockReset().mockReturnValue(renderer)
    mockReducedMotion(false)
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  async function startIntro() {
    const mounted = await mountPlaying(false)
    const finished = vi.fn()
    const done = mounted.scene.play().then(finished)
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
    vi.advanceTimersByTime(2000)
    expect(mounted.sound.play).toHaveBeenCalledWith('mechanicsRoll')
    expect(finished).not.toHaveBeenCalled()
    return { ...mounted, done }
  }

  async function startWhileBackdropLoads() {
    let complete!: () => void
    renderer.ready = new Promise<void>((resolve) => { complete = resolve })
    const sound = { play: vi.fn(), stop: vi.fn(), unlock: vi.fn(), setMuted: vi.fn(), dispose: vi.fn() }
    const wrapper = await mountSuspended(MechanicsScene, { props: { sound } })
    await vi.waitFor(() => expect(createRenderer).toHaveBeenCalledOnce())
    const scene = wrapper.vm as unknown as { play: () => Promise<void>; skip: () => void }
    const finished = vi.fn()
    const done = scene.play().then(finished)
    vi.advanceTimersByTime(2000)
    expect(frames).toHaveLength(0)
    expect(finished).not.toHaveBeenCalled()
    return { wrapper, scene, sound, done, complete }
  }

  it('«Пропустить» при загрузке фона: поздняя готовность не запускает интро', async () => {
    const { wrapper, scene, sound, done, complete } = await startWhileBackdropLoads()
    scene.skip()
    await done
    // IntroPlayer переводит сцену в active сразу после пропуска.
    await wrapper.setProps({ active: true })
    complete()
    await vi.waitFor(() => expect(wrapper.get('canvas').classes()).toContain('mechanics-scene__canvas--ready'))
    expect(wrapper.emitted('clean')).toHaveLength(1)
    expect(sound.play).not.toHaveBeenCalled()
    expect(frames.every(({ settled }) => settled)).toBe(true)
    expect(isOnButton(lastFrame().state)).toBe(true)
    expectNoMoreFrames()
    wrapper.unmount()
  })

  it.each(['размонтирование', 'потеря контекста'])('%s при загрузке фона: поздних кадров и звука нет', async (reason) => {
    const { wrapper, sound, done, complete } = await startWhileBackdropLoads()
    if (reason === 'размонтирование') {
      wrapper.unmount()
    } else {
      wrapper.get('canvas').element.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
      await wrapper.vm.$nextTick()
      expect(wrapper.classes()).toContain('mechanics-scene--poster')
    }
    await done
    expect(renderer.dispose).toHaveBeenCalledOnce()
    complete()
    await new Promise((resolve) => setTimeout(resolve, 0))
    vi.advanceTimersByTime(3000)
    expect(frames).toHaveLength(0)
    expect(sound.play).not.toHaveBeenCalled()
    if (reason === 'потеря контекста') {
      expect(wrapper.get('canvas').classes()).not.toContain('mechanics-scene__canvas--ready')
      expect(wrapper.emitted('clean')).toHaveLength(1)
      wrapper.unmount()
      expect(renderer.dispose).toHaveBeenCalledOnce()
    }
  })

  function expectNoMoreFrames() {
    const count = frames.length
    vi.advanceTimersByTime(3000)
    expect(frames).toHaveLength(count)
  }

  it('потеря контекста посреди интро: интро завершается один раз, вместо сцены постер', async () => {
    const { wrapper, sound, done } = await startIntro()
    wrapper.get('canvas').element.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    await done
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('clean')).toHaveLength(1)
    expect(wrapper.classes()).toContain('mechanics-scene--poster')
    expect(sound.stop).toHaveBeenCalled()
    expect(renderer.dispose).toHaveBeenCalledOnce()
    expectNoMoreFrames()
    wrapper.unmount()
  })

  it.each([
    ['WebGL2 нет', () => null],
    ['шейдер не собрался', () => { throw new Error('Mechanics shader failed') }],
  ])('%s: постер, интро завершается сразу', async (_name, create) => {
    createRenderer.mockImplementation(create)
    const wrapper = await mountSuspended(MechanicsScene)
    await (wrapper.vm as unknown as { play: () => Promise<void> }).play()
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('clean')).toHaveLength(1)
    expect(wrapper.classes()).toContain('mechanics-scene--poster')
    expect(frames).toHaveLength(0)
    wrapper.unmount()
  })

  it('«Пропустить» посреди интро: звук остановлен, сцена в покое', async () => {
    const { wrapper, scene, sound, done } = await startIntro()
    scene.skip()
    await done
    expect(wrapper.emitted('clean')).toHaveLength(1)
    expect(sound.stop).toHaveBeenCalled()
    expect(lastFrame().settled).toBe(true)
    expect(isOnButton(lastFrame().state)).toBe(true)
    expectNoMoreFrames()
    wrapper.unmount()
  })

  it('вкладку скрыли посреди интро: интро завершается, сцена в покое', async () => {
    const { wrapper, done } = await startIntro()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await done
    expect(lastFrame().settled).toBe(true)
    expectNoMoreFrames()
    hidden.mockRestore()
    wrapper.unmount()
  })

  it('размонтирование посреди интро: обещание завершено, ресурсы освобождены, кадров больше нет', async () => {
    const { wrapper, sound, done } = await startIntro()
    wrapper.unmount()
    await done
    expect(renderer.dispose).toHaveBeenCalledOnce()
    expect(sound.stop).toHaveBeenCalled()
    expectNoMoreFrames()
  })

  it('размонтирование во время хода маятника: ресурсы освобождены, кадров больше нет', async () => {
    const { wrapper, scene } = await mountPlaying()
    scene.advance()
    vi.advanceTimersByTime(300)
    wrapper.unmount()
    expect(renderer.dispose).toHaveBeenCalledOnce()
    expectNoMoreFrames()
  })

  it('размонтирование до конца загрузки: обещание завершено, рендер не создаётся', async () => {
    const wrapper = await mountSuspended(MechanicsScene)
    const created = createRenderer.mock.calls.length
    const done = (wrapper.vm as unknown as { play: () => Promise<void> }).play()
    wrapper.unmount()
    await done
    await new Promise((resolve) => setTimeout(resolve, 20))
    // Загрузка могла закончиться ещё до размонтирования: тогда рендер обязан быть освобождён
    expect(createRenderer.mock.calls.length).toBe(created)
    expect(renderer.dispose).toHaveBeenCalledTimes(created)
    expectNoMoreFrames()
  })
})
