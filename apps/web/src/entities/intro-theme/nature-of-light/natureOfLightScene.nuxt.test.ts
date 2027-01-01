import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { createQuestionSwap } from '../entrance'
import { LOAD_TIMEOUT_MS } from '../withTimeout'
import NatureOfLightScene from './NatureOfLightScene.vue'

const { times, renderer, create } = vi.hoisted(() => {
  const times: number[] = []
  const renderer = { render: (time: number) => times.push(time) > 0, resize: () => {}, dispose: vi.fn() }
  return { times, renderer, create: vi.fn() }
})
vi.mock('./renderer', async () => ({
  ...(await vi.importActual<typeof import('./motion')>('./motion')),
  createNatureOfLightRenderer: create,
}))

const INTRO_MS = 7500
const SWAP_MS = 1300
const RELEASE_MS = 600
const FRAME_MS = 16
const INTRO_SOUNDS = ['lightBeam', 'lightMirror', 'lightPrism', 'lightSpectrum', 'lightMerge', 'lightBloom']

function mockReducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: () => {}, removeEventListener: () => {} }))
}

async function mountScene(props: { active?: boolean } = {}) {
  const sound = { play: vi.fn(), stop: vi.fn(), unlock: vi.fn(), setMuted: vi.fn(), dispose: vi.fn() }
  const wrapper = await mountSuspended(NatureOfLightScene, { props: { sound, ...props } })
  const layer = wrapper.get('.rainbow-layer').element
  // happy-dom не считает раскладку, а место радуги зависит от размера
  Object.defineProperties(layer, { clientWidth: { value: 1366 }, clientHeight: { value: 768 } })
  const fan = wrapper.findAll<HTMLElement>('.rainbow-layer__part')[1]!.element
  return {
    wrapper,
    sound,
    played: () => sound.play.mock.calls.flat(),
    isLit: () => wrapper.classes().includes('nature-of-light-scene--lit'),
    // От 1 (слева) до −1 (справа)
    turn: () => Number(/scaleX\((.+?)\)/.exec(fan.style.transform)![1]),
    scene: wrapper.vm as unknown as { advance: () => void; play: () => Promise<void>; skip: () => void },
  }
}

async function mountInGame() {
  const mounted = await mountScene({ active: true })
  mounted.scene.advance()
  vi.advanceTimersByTime(SWAP_MS + FRAME_MS * 2)
  mounted.sound.play.mockClear()
  expect(mounted.turn()).toBe(-1)
  return mounted
}

async function startIntro(mounted: Awaited<ReturnType<typeof mountScene>>) {
  await vi.waitFor(() => expect(mounted.wrapper.find('.nature-of-light-scene__canvas--visible').exists()).toBe(true))
  const finished = vi.fn()
  void mounted.scene.play().then(finished)
  // Настоящая пауза: сцена дожидается готовности и ставит первый кадр
  await new Promise((resolve) => setImmediate(resolve))
  return finished
}

beforeEach(() => {
  times.length = 0
  renderer.dispose.mockClear()
  create.mockReset().mockResolvedValue(renderer)
  mockReducedMotion(false)
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('«Природа света»: интро', () => {
  it('спектральная обложка остаётся над готовым WebGL-кадром до нажатия «Начать»', async () => {
    const mounted = await mountScene()
    const poster = () => mounted.wrapper.find('.nature-of-light-scene__poster')
    expect(poster().exists()).toBe(true)
    await vi.waitFor(() => expect(mounted.wrapper.find('.nature-of-light-scene__canvas--visible').exists()).toBe(true))
    expect(poster().exists()).toBe(true)
    await startIntro(mounted)
    await vi.advanceTimersByTimeAsync(300)
    await mounted.wrapper.vm.$nextTick()
    expect(poster().exists()).toBe(false)
    expect(mounted.isLit()).toBe(false)
    mounted.wrapper.unmount()
  })

  it('идёт до конца со звуками по порядку, затем светлый фон, видеокарта свободна, последний звук не обрывается', async () => {
    const mounted = await mountScene()
    const finished = await startIntro(mounted)
    vi.advanceTimersByTime(INTRO_MS - 100)
    expect(mounted.isLit()).toBe(false)
    vi.advanceTimersByTime(200)
    await vi.waitFor(() => expect(finished).toHaveBeenCalled())
    await mounted.wrapper.vm.$nextTick()
    expect(mounted.isLit()).toBe(true)
    expect(mounted.played()).toEqual(INTRO_SOUNDS)
    expect(mounted.sound.stop).not.toHaveBeenCalled()

    vi.advanceTimersByTime(RELEASE_MS)
    expect(renderer.dispose).toHaveBeenCalled()
    const count = times.length
    vi.advanceTimersByTime(3000)
    expect(times).toHaveLength(count)
    mounted.wrapper.unmount()
  })

  it('«Пропустить» посреди интро: сразу светлый фон, звук остановлен, больше ничего не звучит', async () => {
    const mounted = await mountScene()
    const finished = await startIntro(mounted)
    vi.advanceTimersByTime(1000)
    mounted.scene.skip()
    await vi.waitFor(() => expect(finished).toHaveBeenCalled())
    await mounted.wrapper.vm.$nextTick()
    expect(mounted.isLit()).toBe(true)
    expect(mounted.sound.stop).toHaveBeenCalled()
    const count = mounted.played().length
    vi.advanceTimersByTime(INTRO_MS)
    expect(mounted.played()).toHaveLength(count)
    mounted.wrapper.unmount()
  })

  it.each([
    ['вкладку скрыли', (wrapper: Awaited<ReturnType<typeof mountScene>>['wrapper']) => {
      void wrapper
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
    }],
    ['контекст видеокарты потерян', (wrapper: Awaited<ReturnType<typeof mountScene>>['wrapper']) => {
      wrapper.get('.nature-of-light-scene__canvas').element.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    }],
  ])('%s: интро заканчивается, вопрос не ждёт, радуга на месте', async (_name, interrupt) => {
    const mounted = await mountScene()
    const finished = await startIntro(mounted)
    vi.advanceTimersByTime(2000)
    interrupt(mounted.wrapper)
    await vi.waitFor(() => expect(finished).toHaveBeenCalled())
    await mounted.wrapper.vm.$nextTick()
    expect(mounted.isLit()).toBe(true)
    expect(mounted.wrapper.emitted('clean')).toHaveLength(1)
    expect(mounted.sound.stop).toHaveBeenCalled()
    expect((mounted.wrapper.get('.rainbow-layer').element as HTMLElement).style.opacity).toBe('1')
    mounted.wrapper.unmount()
  })

  it('уход со страницы посреди интро: ожидание завершено, видеокарта свободна, кадров больше нет', async () => {
    const mounted = await mountScene()
    const finished = await startIntro(mounted)
    vi.advanceTimersByTime(1000)
    mounted.wrapper.unmount()
    await vi.waitFor(() => expect(finished).toHaveBeenCalled())
    expect(renderer.dispose).toHaveBeenCalled()
    expect(mounted.sound.stop).toHaveBeenCalled()
    const count = times.length
    vi.advanceTimersByTime(INTRO_MS)
    expect(times).toHaveLength(count)
  })

  it('сцена готовится слишком долго: игра начинается без интро, созданное потом освобождается', async () => {
    let finishSetup = (_value: typeof renderer) => {}
    create.mockReturnValue(new Promise((resolve) => (finishSetup = resolve)))
    const { wrapper, scene, isLit } = await mountScene()
    await vi.waitFor(() => expect(create).toHaveBeenCalled())
    const finished = vi.fn()
    void scene.play().then(finished)
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS)
    expect(finished).toHaveBeenCalled()
    expect(isLit()).toBe(true)
    expect((create.mock.calls[0]![2] as AbortSignal).aborted).toBe(true)
    finishSetup(renderer)
    await vi.waitFor(() => expect(renderer.dispose).toHaveBeenCalled())
    wrapper.unmount()
  })

  it('уход со страницы, пока сцена готовится: созданное потом сразу освобождается', async () => {
    let finishSetup = (_value: typeof renderer) => {}
    create.mockReturnValue(new Promise((resolve) => (finishSetup = resolve)))
    const { wrapper, scene } = await mountScene()
    await vi.waitFor(() => expect(create).toHaveBeenCalled())
    const finished = vi.fn()
    void scene.play().then(finished)
    wrapper.unmount()
    expect((create.mock.calls[0]![2] as AbortSignal).aborted).toBe(true)
    finishSetup(renderer)
    await vi.waitFor(() => expect(renderer.dispose).toHaveBeenCalled())
    expect(finished).toHaveBeenCalled()
    expect(times).toEqual([])
  })

  it.each([
    ['WebGL нет', () => create.mockResolvedValue(null)],
    ['сцена не создалась', () => create.mockRejectedValue(new Error('WebGL'))],
  ])('%s: до игры готовый кадр, интро сразу пропускается', async (_name, breakWebGl) => {
    breakWebGl()
    const { wrapper, scene, isLit } = await mountScene()
    await vi.waitFor(() => expect(wrapper.find('.nature-of-light-scene__poster').exists()).toBe(true))
    await scene.play()
    await wrapper.vm.$nextTick()
    expect(isLit()).toBe(true)
    wrapper.unmount()
  })

  it('reduced motion: сцена не создаётся, радуга переставляется без движения и звука', async () => {
    mockReducedMotion(true)
    const { wrapper, scene, turn, played } = await mountScene()
    expect(wrapper.find('.nature-of-light-scene__poster').exists()).toBe(true)
    expect(create).not.toHaveBeenCalled()
    await scene.play()
    scene.advance()
    expect(turn()).toBe(-1)
    expect(played()).toEqual([])
    wrapper.unmount()
  })
})

describe('«Природа света»: смена вопроса', () => {
  it('радуга через белый луч переходит на другую сторону и обратно, звук у каждой стороны свой', async () => {
    const { wrapper, scene, turn, played } = await mountInGame()
    scene.advance()
    vi.advanceTimersByTime(SWAP_MS / 2)
    expect(Math.abs(turn())).toBeLessThan(0.1)
    vi.advanceTimersByTime(SWAP_MS)
    expect(turn()).toBe(1)
    scene.advance()
    vi.advanceTimersByTime(SWAP_MS + FRAME_MS * 2)
    expect(turn()).toBe(-1)
    expect(played()).toEqual(['lightBack', 'lightForward'])
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1)
    wrapper.unmount()
  })

  it.each([[2, -1], [3, 1], [5, 1]])('%i быстрых переключений: без скачков, итог по чётности', async (count, expected) => {
    const { wrapper, scene, turn } = await mountInGame()
    let previous = turn()
    const step = (frames: number) => {
      for (let index = 0; index < frames; index++) {
        vi.advanceTimersByTime(FRAME_MS)
        expect(Math.abs(turn() - previous)).toBeLessThan(0.06)
        previous = turn()
      }
    }
    for (let index = 0; index < count; index++) {
      scene.advance()
      step(12)
    }
    step(100)
    expect(turn()).toBe(expected)
    wrapper.unmount()
  })

  it('скрытая вкладка: сразу новое положение, без звука; идущий поворот заканчивается', async () => {
    const { wrapper, scene, turn, played } = await mountInGame()
    scene.advance()
    vi.advanceTimersByTime(300)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(turn()).toBe(1)
    scene.advance()
    expect(turn()).toBe(-1)
    expect(played()).toEqual(['lightBack'])
    hidden.mockRestore()
    wrapper.unmount()
  })

  it('новый вопрос не ждёт радугу, при reduced motion она не двигается', async () => {
    const advance = vi.fn()
    const targets = { card: document.createElement('div'), items: [] }
    await createQuestionSwap('nature-of-light', false, null, { stage: document.body, advance }).enter(targets)
    expect(advance).toHaveBeenCalledOnce()
    expect(targets.card.inert).toBeFalsy()
    await createQuestionSwap('nature-of-light', true, null, { stage: document.body, advance }).enter(targets)
    expect(advance).toHaveBeenCalledOnce()
  })
})
