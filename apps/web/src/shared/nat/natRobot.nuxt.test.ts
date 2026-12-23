import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import NatFigure from './NatFigure.vue'
import NatRobot from './NatRobot.vue'
import { NAT_STILL } from './lib/natStill'

const FRAME_STEP_MS = 20
const SETTLE_FRAMES = 80
const EXTRA_FRAMES = 20
const POINTER_TARGET = { clientX: 500, clientY: 288 }

let wrapper: VueWrapper | undefined
let clock: number
let scheduledFrames: Map<number, FrameRequestCallback>
let nextFrameId: number

function stubBrowserApis() {
  clock = 0
  scheduledFrames = new Map()
  nextFrameId = 0
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    nextFrameId += 1
    scheduledFrames.set(nextFrameId, callback)
    return nextFrameId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => scheduledFrames.delete(id))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private readonly callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {}

    observe() {
      this.callback([{ isIntersecting: true }])
    }

    disconnect() {}
  })
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
}

async function runFrame() {
  clock += FRAME_STEP_MS
  const frames = [...scheduledFrames.values()]
  scheduledFrames.clear()
  frames.forEach(frame => frame(clock))
  await nextTick()
}

async function runFrames(count: number) {
  for (let i = 0; i < count; i += 1) await runFrame()
}

beforeEach(() => {
  stubBrowserApis()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('NatRobot', () => {
  it('неразбуженный Нат на экране стоит на паузе, но не скрыт', async () => {
    wrapper = await mountSuspended(NatRobot, {
      props: { label: 'Нат' },
      global: { provide: { [NAT_STILL as symbol]: { isAwake: ref(false) } } },
    })

    expect(wrapper.classes()).toContain('nat-robot--paused')
    expect(wrapper.classes()).not.toContain('nat-robot--offscreen')
  })

  it('в покое не обновляет gaze и не вызывает лишних ререндеров', async () => {
    wrapper = await mountSuspended(NatRobot, { props: { label: 'Нат', followsCursor: true } })
    const figure = wrapper.findComponent(NatFigure)
    const initialGaze = figure.props('gaze')
    const setAttribute = vi.spyOn(Element.prototype, 'setAttribute')

    await runFrames(EXTRA_FRAMES)

    expect(figure.props('gaze')).toBe(initialGaze)
    expect(setAttribute).not.toHaveBeenCalled()
  })

  it('когда взгляд доходит до цели в пределах GAZE_SETTLE_EPSILON, обновления gaze и ререндеры прекращаются', async () => {
    wrapper = await mountSuspended(NatRobot, { props: { label: 'Нат', followsCursor: true } })
    const figure = wrapper.findComponent(NatFigure)
    const initialGaze = figure.props('gaze')
    const setAttribute = vi.spyOn(Element.prototype, 'setAttribute')

    window.dispatchEvent(new PointerEvent('pointermove', POINTER_TARGET))
    await runFrame()

    expect(figure.props('gaze')).not.toBe(initialGaze)
    expect(setAttribute).toHaveBeenCalled()

    await runFrames(SETTLE_FRAMES)
    const settledGaze = figure.props('gaze')
    setAttribute.mockClear()

    await runFrames(EXTRA_FRAMES)

    expect(figure.props('gaze')).toBe(settledGaze)
    expect(setAttribute).not.toHaveBeenCalled()
  })
})
