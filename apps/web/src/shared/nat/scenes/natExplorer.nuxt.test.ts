import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { playExplorerSound } from '../lib/natSounds'
import NatExplorer from './NatExplorer.vue'

vi.mock('../lib/natSounds', () => ({
  playExplorerSound: vi.fn(),
}))

const FRAME_STEP_MS = 40
const INBOUND_FRAMES = 10
const INSPECT_FRAMES = 32
const OUTBOUND_FRAMES = 10
const COMPLETE_FRAMES = 8
const JUMP_TO_OUTBOUND_MS = 1800

let wrapper: VueWrapper | undefined
let clock: number
let scheduledFrames: Map<number, FrameRequestCallback>
let nextFrameId: number
let intersectionCallback: IntersectionObserverCallback | undefined

interface FakeMatrix {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
  inverse: () => FakeMatrix
  multiply: (other: FakeMatrix) => FakeMatrix
}

function makeMatrix(e: number, f: number): FakeMatrix {
  const matrix: FakeMatrix = {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e,
    f,
    inverse: () => makeMatrix(-e, -f),
    multiply: (other) => makeMatrix(e + other.e, f + other.f),
  }
  return matrix
}

function stubBrowserApis(isReducedMotion = false) {
  clock = 0
  scheduledFrames = new Map()
  nextFrameId = 0
  intersectionCallback = undefined
  vi.stubGlobal('matchMedia', () => ({ matches: isReducedMotion }))
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    nextFrameId += 1
    scheduledFrames.set(nextFrameId, callback)
    return nextFrameId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => scheduledFrames.delete(id))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: IntersectionObserverCallback) {
      intersectionCallback = cb
    }

    observe() {}

    disconnect() {}
  })
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
}

async function runFrame(stepMs = FRAME_STEP_MS) {
  clock += stepMs
  const frames = [...scheduledFrames.values()]
  scheduledFrames.clear()
  frames.forEach(frame => frame(clock))
  await nextTick()
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function stubExplorerCtm() {
  const lensEl = wrapper!.find('g[transform="translate(348 272)"]').element as SVGElement & { getCTM?: () => FakeMatrix }
  const sources = wrapper!.findAll('.nat-explorer__objects > g > g')
  const lensGetCtm = vi.fn(() => makeMatrix(348, 272))
  lensEl.getCTM = lensGetCtm
  const sourceGetCtms = sources.map((source, i) => {
    const fn = vi.fn(() => makeMatrix(60 + i * 20, 120 + i * 10))
    ;(source.element as SVGElement & { getCTM?: () => FakeMatrix }).getCTM = fn
    return fn
  })
  return { lensGetCtm, sourceGetCtms }
}

describe('NatExplorer', () => {
  it('кэширует getCTM на старте подлёта и возврата вместо вызова на каждом кадре RAF', async () => {
    stubBrowserApis(false)
    // В happy-dom нет SVGGraphicsElement — подставляем SVGElement, чтобы сработала проверка instanceof
    vi.stubGlobal('SVGGraphicsElement', SVGElement)

    wrapper = await mountSuspended(NatExplorer)
    const { lensGetCtm, sourceGetCtms } = stubExplorerCtm()
    const sourceGetCtm = sourceGetCtms[0]!

    await wrapper.find('.nat-robot').trigger('click')
    await nextTick()

    expect(lensGetCtm).toHaveBeenCalledTimes(1)
    expect(sourceGetCtm).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.nat-explorer__sample').attributes('transform')).toContain('matrix(')

    for (let i = 0; i < INBOUND_FRAMES; i += 1) await runFrame()

    expect(lensGetCtm).toHaveBeenCalledTimes(1)
    expect(sourceGetCtm).toHaveBeenCalledTimes(1)

    for (let i = 0; i < INSPECT_FRAMES; i += 1) await runFrame()

    expect(lensGetCtm).toHaveBeenCalledTimes(1)
    expect(sourceGetCtm).toHaveBeenCalledTimes(1)

    await runFrame()

    expect(lensGetCtm).toHaveBeenCalledTimes(2)
    expect(sourceGetCtm).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.nat-explorer__sample').attributes('transform')).toContain('matrix(')

    for (let i = 0; i < OUTBOUND_FRAMES; i += 1) await runFrame()

    expect(lensGetCtm).toHaveBeenCalledTimes(2)
    expect(sourceGetCtm).toHaveBeenCalledTimes(2)

    for (let i = 0; i < COMPLETE_FRAMES; i += 1) await runFrame()

    expect(wrapper.find('.nat-explorer__sample').exists()).toBe(false)
  })

  it('при прерывании кликом во время полёта захватывает getCTM для следующего предмета', async () => {
    stubBrowserApis(false)
    vi.stubGlobal('SVGGraphicsElement', SVGElement)

    wrapper = await mountSuspended(NatExplorer)
    const { lensGetCtm, sourceGetCtms } = stubExplorerCtm()

    await wrapper.find('.nat-robot').trigger('click')
    await runFrame()
    expect(sourceGetCtms[0]).toHaveBeenCalledTimes(1)

    await wrapper.find('.nat-robot').trigger('click')
    await nextTick()

    expect(lensGetCtm).toHaveBeenCalledTimes(2)
    expect(sourceGetCtms[1]).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.nat-explorer__sample').attributes('transform')).toContain('matrix(')
  })

  it('при большом скачке dt сразу в фазу возврата перезахватывает getCTM', async () => {
    stubBrowserApis(false)
    vi.stubGlobal('SVGGraphicsElement', SVGElement)

    wrapper = await mountSuspended(NatExplorer)
    const { lensGetCtm, sourceGetCtms } = stubExplorerCtm()

    await wrapper.find('.nat-robot').trigger('click')
    await nextTick()
    expect(lensGetCtm).toHaveBeenCalledTimes(1)

    await runFrame(JUMP_TO_OUTBOUND_MS)

    expect(lensGetCtm).toHaveBeenCalledTimes(2)
    expect(sourceGetCtms[0]).toHaveBeenCalledTimes(2)
  })

  it('при reduced motion не вызывает getCTM', async () => {
    stubBrowserApis(true)
    vi.stubGlobal('SVGGraphicsElement', SVGElement)

    wrapper = await mountSuspended(NatExplorer)
    const { lensGetCtm, sourceGetCtms } = stubExplorerCtm()

    await wrapper.find('.nat-robot').trigger('click')
    await nextTick()

    expect(lensGetCtm).not.toHaveBeenCalled()
    expect(sourceGetCtms[0]).not.toHaveBeenCalled()
    expect(wrapper.find('.nat-explorer__sample').exists()).toBe(true)
  })

  it('гасит звук при уходе сцены за пределы экрана', async () => {
    const stop = vi.fn()
    vi.mocked(playExplorerSound).mockReturnValueOnce(stop)
    stubBrowserApis(false)
    vi.stubGlobal('SVGGraphicsElement', SVGElement)

    wrapper = await mountSuspended(NatExplorer)
    stubExplorerCtm()

    await wrapper.find('.nat-robot').trigger('click')
    expect(stop).not.toHaveBeenCalled()

    intersectionCallback?.([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
