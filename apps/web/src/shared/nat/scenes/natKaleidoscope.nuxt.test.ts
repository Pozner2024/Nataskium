import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { playKaleidoscopeSound } from '../lib/natSounds'
import NatKaleidoscope from './NatKaleidoscope.vue'

vi.mock('../lib/natSounds', () => ({
  playKaleidoscopeSound: vi.fn(),
}))

const FRAME_STEP_MS = 20
const CRYSTAL_COUNT = 30
const SPARK_COUNT = 10
const JOIN_FRAMES = 55
const HOLD_FRAMES = 40
const SCATTER_STEP_MS = 100
const SCATTER_FRAMES = 45

let wrapper: VueWrapper | undefined
let clock: number
let scheduledFrames: Map<number, FrameRequestCallback>
let nextFrameId: number
let intersectionCallback: IntersectionObserverCallback | undefined

function stubBrowserApis(isReducedMotion: boolean) {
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

async function mountKaleidoscope({ isReducedMotion = false } = {}) {
  stubBrowserApis(isReducedMotion)
  wrapper = await mountSuspended(NatKaleidoscope)
}

async function runFrame(stepMs = FRAME_STEP_MS) {
  clock += stepMs
  const frames = [...scheduledFrames.values()]
  scheduledFrames.clear()
  frames.forEach(frame => frame(clock))
  await nextTick()
}

function gemGroups() {
  return wrapper!.findAll('.nat-kaleidoscope__glass > g')
}

function sparkNodes() {
  return wrapper!.findAll('use')
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('NatKaleidoscope', () => {
  it('в покое обновляет transform стёклышек и искр напрямую без пересборки полигонов', async () => {
    await mountKaleidoscope()

    const gems = gemGroups()
    const sparks = sparkNodes()
    expect(gems).toHaveLength(CRYSTAL_COUNT)
    expect(sparks).toHaveLength(SPARK_COUNT)

    const initialTransform = gems[0]!.attributes('transform')
    const initialSpark = sparks[0]!.attributes('transform')
    const initialPoints = gems[0]!.find('polygon').attributes('points')
    expect(initialTransform).toContain('translate(')
    expect(initialSpark).toContain('translate(')

    await runFrame()
    await runFrame()

    expect(gems[0]!.attributes('transform')).not.toBe(initialTransform)
    expect(sparks[0]!.attributes('transform')).not.toBe(initialSpark)
    expect(gems[0]!.find('polygon').attributes('points')).toBe(initialPoints)
  })

  it('собирает узор по клику и снимает transform покачивания на время удержания', async () => {
    await mountKaleidoscope()
    const initialPoints = gemGroups()[0]!.find('polygon').attributes('points')

    await wrapper!.find('.nat-robot').trigger('click')
    for (let i = 0; i < JOIN_FRAMES; i += 1) await runFrame()

    const heldPoints = gemGroups()[0]!.find('polygon').attributes('points')
    expect(heldPoints).not.toBe(initialPoints)
    expect(gemGroups()[0]!.attributes('transform')).toBeUndefined()

    const glassBefore = wrapper!.find('.nat-kaleidoscope__glass').attributes('transform')
    for (let i = 0; i < HOLD_FRAMES; i += 1) await runFrame()

    expect(gemGroups()[0]!.find('polygon').attributes('points')).toBe(heldPoints)
    expect(wrapper!.find('.nat-kaleidoscope__glass').attributes('transform')).not.toBe(glassBefore)
  })

  it('после рассыпания возвращает покачивание и исходные кристаллы', async () => {
    await mountKaleidoscope()
    const initialPoints = gemGroups()[0]!.find('polygon').attributes('points')

    await wrapper!.find('.nat-robot').trigger('click')
    for (let i = 0; i < JOIN_FRAMES; i += 1) await runFrame()
    expect(gemGroups()[0]!.attributes('transform')).toBeUndefined()

    for (let i = 0; i < SCATTER_FRAMES; i += 1) await runFrame(SCATTER_STEP_MS)

    expect(gemGroups()[0]!.find('polygon').attributes('points')).toBe(initialPoints)
    expect(gemGroups()[0]!.attributes('transform')).toContain('translate(')
  })

  it('повторный клик во время удержания начинает сборку следующего узора', async () => {
    await mountKaleidoscope()

    await wrapper!.find('.nat-robot').trigger('click')
    for (let i = 0; i < JOIN_FRAMES; i += 1) await runFrame()
    const firstPatternPoints = gemGroups()[0]!.find('polygon').attributes('points')

    await wrapper!.find('.nat-robot').trigger('click')
    await nextTick()
    expect(gemGroups()[0]!.attributes('transform')).toContain('translate(')

    for (let i = 0; i < JOIN_FRAMES; i += 1) await runFrame()
    expect(gemGroups()[0]!.find('polygon').attributes('points')).not.toBe(firstPatternPoints)
    expect(gemGroups()[0]!.attributes('transform')).toBeUndefined()
  })

  it('при reduced motion сразу переключает узор по клику', async () => {
    await mountKaleidoscope({ isReducedMotion: true })
    const initialPoints = gemGroups()[0]!.find('polygon').attributes('points')

    await wrapper!.find('.nat-robot').trigger('click')
    await nextTick()

    expect(gemGroups()[0]!.find('polygon').attributes('points')).not.toBe(initialPoints)
    expect(gemGroups()[0]!.attributes('transform')).toBeUndefined()
  })

  it('гасит звук при уходе сцены за пределы экрана', async () => {
    const stop = vi.fn()
    vi.mocked(playKaleidoscopeSound).mockReturnValueOnce(stop)
    await mountKaleidoscope()

    await wrapper!.find('.nat-robot').trigger('click')
    expect(stop).not.toHaveBeenCalled()

    intersectionCallback?.([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
