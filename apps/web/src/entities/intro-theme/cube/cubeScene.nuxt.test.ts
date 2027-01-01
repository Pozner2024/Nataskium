import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CubeScene from './CubeScene.vue'

const { createRenderer, draw, dispose } = vi.hoisted(() => ({ createRenderer: vi.fn(), draw: vi.fn(), dispose: vi.fn() }))
vi.mock('./renderer', () => ({ DURATION: 10, HANDOFF_SECONDS: 9, createRenderer }))

async function mountReady() {
  const wrapper = await mountSuspended(CubeScene, { props: { sound: null, active: false } })
  await vi.waitFor(() => expect(createRenderer).toHaveBeenCalledOnce())
  return wrapper
}

beforeEach(() => {
  createRenderer.mockReturnValue({ draw, dispose, resize: vi.fn(), reduceResolution: vi.fn(), targetFps: 30 })
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('«Числовой код» под обложкой', () => {
  it('готовится заранее, «Начать» берёт готовую сцену', async () => {
    const wrapper = await mountReady()
    expect(draw).not.toHaveBeenCalled()
    void wrapper.vm.play()
    await vi.waitFor(() => expect(draw).toHaveBeenCalledWith(0))
    expect(createRenderer).toHaveBeenCalledOnce()
    wrapper.unmount()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('контекст потерян до «Начать»: обложка остаётся, сцена готовится заново на новом холсте', async () => {
    const wrapper = await mountReady()
    const lost = wrapper.find('canvas').element
    await wrapper.find('canvas').trigger('webglcontextlost')
    expect(wrapper.emitted('clean')).toBeUndefined()
    expect(wrapper.find('.cube-scene__cover').exists()).toBe(true)
    expect(dispose).toHaveBeenCalledOnce()
    void wrapper.vm.play()
    await vi.waitFor(() => expect(draw).toHaveBeenCalledWith(0))
    expect(createRenderer.mock.lastCall![0]).not.toBe(lost)
    wrapper.unmount()
  })

  it('«Пропустить» до «Начать» освобождает сцену', async () => {
    const wrapper = await mountReady()
    wrapper.vm.skip()
    expect(dispose).toHaveBeenCalledOnce()
    expect(wrapper.emitted('clean')).toHaveLength(1)
    wrapper.unmount()
  })
})
