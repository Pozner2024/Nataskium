import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CrystallizationScene from './crystallization/CrystallizationScene.vue'
import CubeScene from './cube/CubeScene.vue'
import type { IntroSound } from './types'

const { draw, lighten, deviceTier } = vi.hoisted(() => ({ draw: vi.fn(), lighten: vi.fn(), deviceTier: vi.fn() }))
vi.mock('./cube/renderer', async (original) => {
  const { pickQuality } = await original<typeof import('./cube/renderer')>()
  return {
    DURATION: 16,
    HANDOFF_SECONDS: 15,
    createRenderer: (canvas: HTMLCanvasElement) => ({
      draw, dispose: vi.fn(), resize: vi.fn(), reduceResolution: lighten,
      targetFps: pickQuality(canvas.clientWidth, canvas.clientHeight, navigator.hardwareConcurrency, deviceTier() === 'weak').fps,
    }),
  }
})
vi.mock('./crystallization/renderer', () => ({
  DURATION: 16,
  HANDOFF_SECONDS: 15,
  deviceTier,
  loadPictures: async () => ({}),
  createRenderer: async () => ({ draw, dispose: vi.fn(), resize: vi.fn(), warmUp: async () => true, reduceQuality: lighten, tier: deviceTier() }),
}))

const SECONDS = 4
const DESKTOP = { width: 1280, height: 720, cores: 8, tier: 'desktop' }
const WEAK = { width: 390, height: 844, cores: 4, tier: 'weak' }
let now = 0
let queue: FrameRequestCallback[] = []

function createSound() {
  return { unlock: vi.fn(), play: vi.fn(), playIntro: vi.fn(), setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() } satisfies IntroSound
}

async function start(scene: typeof CubeScene | typeof CrystallizationScene, device: typeof DESKTOP) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(device.width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(device.height)
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(device.cores)
  deviceTier.mockReturnValue(device.tier)
  const sound = createSound()
  const wrapper = await mountSuspended(scene, { props: { sound, active: false } })
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queue.push(callback))
  void (wrapper.vm as unknown as { play: () => Promise<void> }).play()
  await vi.waitFor(() => expect(queue).toHaveLength(1))
  draw.mockClear()
  return wrapper
}

// Экран показывает кадры через равные промежутки
function play(hertz: number) {
  for (let i = 0; i < SECONDS * hertz; i++) {
    now += 1000 / hertz
    for (const callback of queue.splice(0)) callback(now)
  }
}

beforeEach(() => {
  now = 1000
  queue = []
  lighten.mockReturnValue(true)
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ getExtension: () => null, getParameter: () => 'Apple GPU' } as never)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe.each([
  ['Куб', CubeScene],
  ['Кристаллизация', CrystallizationScene],
])('частота кадров интро «%s»', (_, scene) => {
  it.each<[string, number, number, typeof DESKTOP]>([
    ['компьютер', 60, 60, DESKTOP],
    ['компьютер', 90, 60, DESKTOP],
    ['компьютер', 120, 60, DESKTOP],
    ['компьютер', 144, 60, DESKTOP],
    ['слабое устройство', 60, 30, WEAK],
    ['слабое устройство', 90, 30, WEAK],
    ['слабое устройство', 120, 30, WEAK],
  ])('%s, экран %i Гц: %i кадров в секунду, качество не падает', async (_name, hertz, fps, device) => {
    const wrapper = await start(scene, device)
    play(hertz)
    const drawn = draw.mock.calls.length / SECONDS
    wrapper.unmount()
    expect(drawn).toBeGreaterThanOrEqual(fps - 1)
    expect(drawn).toBeLessThanOrEqual(fps + 1)
    expect(lighten).not.toHaveBeenCalled()
  })

  it('кадров не хватает — картинка становится легче', async () => {
    const wrapper = await start(scene, DESKTOP)
    play(15)
    wrapper.unmount()
    expect(lighten).toHaveBeenCalled()
  })
})
