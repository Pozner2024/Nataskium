import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useIntroStage } from './useIntroStage'

vi.mock('./device', () => ({ hasGraphics: () => true }))

let unmount: (() => void) | undefined

afterEach(() => {
  unmount?.()
  unmount = undefined
  vi.unstubAllGlobals()
})

describe('useIntroStage: подготовка первого кадра', () => {
  it('не рисует первый кадр повторно при исходном размере, но учитывает реальный поворот', async () => {
    let width = 390
    let height = 844
    const resize = vi.fn()
    const draw = vi.fn()
    const dispose = vi.fn()
    const callbacks = new Map<Element, ResizeObserverCallback>()
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) { callbacks.set(target, this.callback) }
      disconnect() {}
    })
    const TestScene = defineComponent({
      setup() {
        const canvas = ref<HTMLCanvasElement>()
        useIntroStage({
          duration: 6,
          sound: () => null,
          active: () => false,
          onClean: () => {},
          load: async () => {
            const view = canvas.value!
            Object.defineProperties(view, {
              clientWidth: { get: () => width },
              clientHeight: { get: () => height },
            })
            return { view, resize, draw, dispose }
          },
        })
        return () => h('canvas', { ref: canvas })
      },
    })
    const wrapper = await mountSuspended(TestScene)
    unmount = () => wrapper.unmount()
    await flushPromises()
    const canvas = wrapper.get('canvas').element
    const notify = () => callbacks.get(canvas)!([{ target: canvas, contentRect: canvas.getBoundingClientRect(), borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [] }], {} as ResizeObserver)
    expect(draw).toHaveBeenCalledOnce()
    expect(resize).toHaveBeenCalledWith(390, 844, 1, true)
    notify()
    expect(draw).toHaveBeenCalledOnce()
    expect(resize).toHaveBeenCalledOnce()
    width = 844
    height = 390
    notify()
    expect(draw).toHaveBeenCalledTimes(2)
    expect(resize).toHaveBeenLastCalledWith(844, 390, 1, true)
    notify()
    expect(draw).toHaveBeenCalledTimes(2)
  })
})
