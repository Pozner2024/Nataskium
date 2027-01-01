import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CrystallizationScene from './crystallization/CrystallizationScene.vue'
import CubeScene from './cube/CubeScene.vue'
import MatrixScene from './matrix/MatrixScene.vue'
import GrainsScene from './sands-of-time/grains/GrainsScene.vue'
import StereometryScene from './stereometry/StereometryScene.vue'
import UniverseScene from './universe/UniverseScene.vue'

const { create, draw, dispose } = vi.hoisted(() => ({ create: vi.fn(), draw: vi.fn(), dispose: vi.fn() }))
vi.mock('./cube/renderer', () => ({ DURATION: 10, HANDOFF_SECONDS: 9, createRenderer: create }))
vi.mock('./matrix/renderer', () => ({ DURATION: 7, createRenderer: create }))
vi.mock('./universe/renderer', () => ({ DURATION: 9, FREEZE_AT: 8, createRenderer: create }))
vi.mock('./crystallization/renderer', () => ({ DURATION: 9, HANDOFF_SECONDS: 8, deviceTier: () => 'mobile', loadPictures: async () => ({}), createRenderer: create }))
vi.mock('./stereometry/renderer', () => ({ CITY_INTRO_SECONDS: 8.5, CITY_IDLE_DELAY: 5, CITY_IDLE_END: 9.9, createStereometryRenderer: create }))
vi.mock('./sands-of-time/grains/stage', () => ({ LANDSCAPE: {}, PORTRAIT: {}, createStage: create }))
vi.mock('./sands-of-time/grains/prepare', async (original) => ({
  ...await original<typeof import('./sands-of-time/grains/prepare')>(),
  deviceTier: () => 'mobile',
  prepareRoutes: () => [Promise.resolve(new ArrayBuffer(8))],
}))

function createScene() {
  return {
    draw, dispose, render: draw, resize: vi.fn(), rehearse: vi.fn(), reduceResolution: vi.fn(), reduceQuality: vi.fn(),
    setRoute: vi.fn(), wait: vi.fn(), warmUp: async () => true, ready: Promise.resolve(), tier: 'mobile', targetFps: 30,
  }
}

beforeEach(() => {
  create.mockImplementation(createScene)
  HTMLImageElement.prototype.decode = vi.fn().mockResolvedValue(undefined)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ getExtension: () => null, getParameter: () => 'Apple GPU' } as never)
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('сцена готовится под обложкой, а не после «Начать»', () => {
  it.each([
    ['Вселенная', UniverseScene],
    ['Матрица', MatrixScene],
    ['Кристаллизация', CrystallizationScene],
    ['Пески времени', GrainsScene],
    ['Числовой код', CubeScene],
    ['Стереометрия', StereometryScene],
  ])('%s', async (_name, scene) => {
    const wrapper = await mountSuspended(scene, { props: { sound: null, active: false } })
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    await flushPromises()
    expect(wrapper.emitted('clean')).toBeUndefined()
    wrapper.unmount()
    expect(dispose).toHaveBeenCalled()
  })

  it.each([
    ['Вселенная', UniverseScene],
    ['Матрица', MatrixScene],
    ['Кристаллизация', CrystallizationScene],
    ['Пески времени', GrainsScene],
    ['Стереометрия', StereometryScene],
  ])('%s: контекст потерян до «Начать» — обложка остаётся, сцена готовится заново', async (_name, scene) => {
    const playIntro = vi.fn()
    const sound = { unlock: vi.fn(), play: vi.fn(), playIntro, setMuted: vi.fn(), stop: vi.fn(), dispose: vi.fn() }
    const wrapper = await mountSuspended(scene, { props: { sound, active: false } })
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    await flushPromises()
    const lost = wrapper.find('canvas').element
    await wrapper.find('canvas').trigger('webglcontextlost')
    expect(wrapper.emitted('clean')).toBeUndefined()
    expect(wrapper.find('canvas').element).not.toBe(lost)
    void wrapper.vm.play()
    await vi.waitFor(() => expect(playIntro).toHaveBeenCalledOnce())
    expect(create).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('Стереометрия: после возвращения на вкладку под обложкой остаётся первый кадр', async () => {
    const wrapper = await mountSuspended(StereometryScene, { props: { sound: null, active: false } })
    await vi.waitFor(() => expect(draw).toHaveBeenCalled())
    await flushPromises()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(draw.mock.lastCall![0]).toBe(0)
    await wrapper.setProps({ active: true })
    await flushPromises()
    expect(draw.mock.lastCall![0]).toBe(8.5)
    wrapper.unmount()
  })
})
