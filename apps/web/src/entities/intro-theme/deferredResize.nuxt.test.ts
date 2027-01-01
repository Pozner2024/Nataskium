import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CubeScene from './cube/CubeScene.vue'
import UniverseScene from './universe/UniverseScene.vue'

const { create, draw, resize, lighten } = vi.hoisted(() => ({ create: vi.fn(), draw: vi.fn(), resize: vi.fn(), lighten: vi.fn() }))
vi.mock('./cube/renderer', () => ({ DURATION: 10, HANDOFF_SECONDS: 9, createRenderer: create }))
vi.mock('./universe/renderer', () => ({ DURATION: 9, FREEZE_AT: 8, createRenderer: create }))

const SLOW_FRAME_MS = 300
let now = 0
let queue: FrameRequestCallback[] = []
let notify: () => void = () => {}

function tick(ms: number) {
  now += ms
  for (const callback of queue.splice(0)) callback(now)
}

beforeEach(() => {
  now = 1000
  queue = []
  create.mockReturnValue({ draw, resize, rehearse: vi.fn(), reduceResolution: lighten, dispose: vi.fn(), ready: Promise.resolve(), targetFps: 30 })
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { notify = callback }
    observe() {}
    disconnect() {}
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

async function play(scene: typeof CubeScene | typeof UniverseScene) {
  const wrapper = await mountSuspended(scene, { props: { sound: null, active: false } })
  await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queue.push(callback))
  void (wrapper.vm as unknown as { play: () => Promise<void> }).play()
  await vi.waitFor(() => expect(queue).toHaveLength(1))
  tick(40)
  resize.mockClear()
  return wrapper
}

it.each([
  ['Числовой код', CubeScene],
  ['Вселенная', UniverseScene],
])('%s: панель браузера двигается — размер меняется один раз, прямо перед кадром', async (_name, scene) => {
  const wrapper = await play(scene)
  notify()
  notify()
  expect(resize).not.toHaveBeenCalled()
  draw.mockClear()
  tick(40)
  expect(resize).toHaveBeenCalledOnce()
  expect(resize.mock.invocationCallOrder[0]).toBeLessThan(draw.mock.invocationCallOrder[0]!)
  tick(40)
  expect(resize).toHaveBeenCalledOnce()
  wrapper.unmount()
})

it('Числовой код: заминка от смены размера не снижает чёткость, обычная — снижает', async () => {
  const wrapper = await play(CubeScene)
  notify()
  for (let i = 0; i < 3; i++) tick(SLOW_FRAME_MS)
  expect(lighten).not.toHaveBeenCalled()
  for (let i = 0; i < 4; i++) tick(SLOW_FRAME_MS)
  expect(lighten).toHaveBeenCalled()
  expect(draw.mock.invocationCallOrder.at(-1)).toBeGreaterThan(lighten.mock.invocationCallOrder.at(-1)!)
  wrapper.unmount()
})
