import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IntroSound } from '../types'
import ChalkboardScene from './ChalkboardScene.vue'
import { DURATION, STAR_COUNT } from './motion'

const board = vi.hoisted(() => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }))
vi.mock('./renderer', () => ({ createChalkboard: (view: HTMLCanvasElement) => ({ ...board, view }) }))
vi.mock('../stage/device', () => ({ hasGraphics: () => true, isLightDevice: () => true }))
vi.mock('../stage/loadImage', () => ({ loadImage: async () => new Image() }))
vi.mock('../stage/weakGraphics', () => ({ isWeakView: () => false, hasWeakGraphics: () => false }))

const REVEAL_MS = DURATION * 1000 - 400
const AFTER_END_MS = 1000
let unmount: (() => void) | undefined

async function mountScene() {
  const sound = { playIntro: vi.fn(), stop: vi.fn(), play: vi.fn(), unlock: vi.fn(), setMuted: vi.fn(), dispose: vi.fn() } satisfies IntroSound
  const wrapper = await mountSuspended(ChalkboardScene, { props: { sound, active: false } })
  unmount = () => wrapper.unmount()
  const scene = wrapper.vm as unknown as { play: () => Promise<void> | undefined; skip: () => void; answer: () => void }
  return { wrapper, scene, sound }
}

describe('Меловая доска', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it.each(['конец', 'пропуск', 'потеря контекста'])('%s при появлении вопроса останавливает звук и отрисовку один раз', async (finish) => {
    vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(0)))
    const { wrapper, scene, sound } = await mountScene()
    await vi.waitFor(() => expect(board.draw).toHaveBeenCalledWith(0))
    vi.useFakeTimers()
    const reveal = scene.play()
    await vi.advanceTimersByTimeAsync(REVEAL_MS)
    await reveal
    expect(sound.playIntro).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toBeUndefined()
    expect(wrapper.get('.chalkboard-scene').attributes('data-chalkboard-end')).toBeDefined()

    if (finish === 'пропуск') scene.skip()
    if (finish === 'потеря контекста') await wrapper.get('canvas').trigger('webglcontextlost')
    if (finish === 'конец') await vi.advanceTimersByTimeAsync(AFTER_END_MS)
    expect(board.dispose).toHaveBeenCalledOnce()
    const frames = board.draw.mock.calls.length
    await vi.advanceTimersByTimeAsync(AFTER_END_MS)
    expect(board.draw).toHaveBeenCalledTimes(frames)
    expect(sound.stop).toHaveBeenCalledOnce()
    expect(wrapper.find('canvas').exists()).toBe(false)
    expect(wrapper.get('.chalkboard-scene').attributes('data-chalkboard-end')).toBeUndefined()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })

  it('пропуск сохраняет все звёзды, а ответы переключают непересекающиеся группы', async () => {
    vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(0)))
    const { wrapper, scene } = await mountScene()
    scene.skip()
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.chalkboard-star')).toHaveLength(STAR_COUNT)
    expect(wrapper.get('.chalkboard-scene').classes()).toContain('chalkboard-scene--still')
    const all = wrapper.findAll('.chalkboard-star')
    scene.answer()
    await wrapper.vm.$nextTick()
    const first = all.filter((star) => star.classes().includes('chalkboard-star--lit'))
    expect(first.length).toBeGreaterThanOrEqual(3)
    expect(first.length).toBeLessThanOrEqual(5)
    scene.answer()
    await wrapper.vm.$nextTick()
    const second = all.filter((star) => star.classes().includes('chalkboard-star--lit'))
    expect(second.length).toBeGreaterThanOrEqual(3)
    expect(second.length).toBeLessThanOrEqual(5)
    expect(first.some((star) => second.includes(star))).toBe(false)
  })

  it('при недоступной модели мела задание сразу открывается без звука и отрисовки', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
    const { wrapper, scene, sound } = await mountScene()
    await scene.play()
    expect(board.draw).not.toHaveBeenCalled()
    expect(sound.playIntro).not.toHaveBeenCalled()
    expect(wrapper.emitted('clean')).toHaveLength(1)
  })
  it.each([
    ['вертикальный экран: за текстом все звёзды', 360, 640, true],
    ['широкий экран: звёзды по краям остаются яркими', 1280, 720, false],
  ])('%s', async (_name, width, height, isEveryStarBehind) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
    try {
      const { wrapper } = await mountScene()
      const behind = wrapper.findAll('.chalkboard-star--behind').length
      expect(behind).toBeGreaterThan(0)
      expect(behind === STAR_COUNT).toBe(isEveryStarBehind)
    } finally {
      vi.restoreAllMocks()
    }
  })
})
