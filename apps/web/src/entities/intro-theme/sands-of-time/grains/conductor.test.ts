import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createConductor } from './conductor'
import type { Tier } from './prepare'
import { momentAt } from './score'
import type { createStage } from './stage'

type Stage = NonNullable<ReturnType<typeof createStage>>

const DURATION = 16
const SECONDS = 4
let now = 0
let queue: FrameRequestCallback[] = []

function conduct(tier: Tier) {
  const stage = { resize: vi.fn(), render: vi.fn() }
  const canvas = { clientWidth: 390, clientHeight: 844 } as HTMLCanvasElement
  const conductor = createConductor(canvas, stage as unknown as Stage, tier)
  conductor.run(DURATION, vi.fn(), vi.fn())
  return { stage, conductor }
}

// Экран показывает кадры через равные промежутки
function play(seconds: number, hertz: number) {
  for (let i = 0; i < seconds * hertz; i++) {
    now += 1000 / hertz
    for (const callback of queue.splice(0)) callback(now)
  }
}

beforeEach(() => {
  now = 1000
  queue = []
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('window', { devicePixelRatio: 2 })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queue.push(callback))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('createConductor «Песков времени»', () => {
  it.each<[Tier, number, number]>([
    ['desktop', 60, 60],
    ['desktop', 90, 60],
    ['desktop', 120, 60],
    ['mobile', 120, 60],
    ['desktop', 144, 60],
    ['weak', 60, 30],
    ['weak', 90, 30],
    ['weak', 120, 30],
  ])('%s, экран %i Гц: %i кадров в секунду, качество не падает', (tier, hertz, fps) => {
    const { stage, conductor } = conduct(tier)
    play(SECONDS, hertz)
    const drawn = stage.render.mock.calls.length / SECONDS
    expect(drawn).toBeGreaterThanOrEqual(fps - 1)
    expect(drawn).toBeLessThanOrEqual(fps + 1)
    expect(conductor.quality()).toEqual({ share: 1, scale: 1 })
  })

  it('репетиция рисует часы вместе с песком, дожидается видеокарты и возвращает первый кадр', () => {
    const stage = { resize: vi.fn(), render: vi.fn(), wait: vi.fn() }
    createConductor({ clientWidth: 390, clientHeight: 844 } as HTMLCanvasElement, stage as unknown as Stage, 'mobile').rehearse()
    const [[seconds], [last]] = stage.render.mock.calls as [[number], [number]]
    const { clock, mix } = momentAt(seconds)
    expect(clock).not.toBeNull()
    expect(mix).toBeGreaterThan(0)
    expect(last).toBe(0)
    expect(stage.wait).toHaveBeenCalledOnce()
  })

  it('кадров не хватает — картинка становится легче', () => {
    const { conductor } = conduct('desktop')
    play(SECONDS, 15)
    expect(conductor.quality().scale).toBeLessThan(1)
    expect(conductor.quality().share).toBeLessThan(1)
  })
})
