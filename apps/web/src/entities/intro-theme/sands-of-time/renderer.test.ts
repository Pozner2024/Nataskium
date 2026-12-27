import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bakeEras, type Baked } from './bake'
import { createRenderer, pickTier } from './renderer'
import { MORPHS } from './timing'

const { render, replace, dispose } = vi.hoisted(() => ({ render: vi.fn(), replace: vi.fn(), dispose: vi.fn() }))
vi.mock('./stage', () => ({ createStage: () => ({ render, replace, dispose }) }))

function bake(): Baked {
  const work = bakeEras({ count: 500, aspect: 1.5 })
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

describe('«Пески времени»: качество', () => {
  const baked = bake()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', { devicePixelRatio: 1 })
  })

  it('облегчение сцены не стирает кадр на экране: размер меняется только вместе с отрисовкой', () => {
    const canvas = { clientWidth: 600, clientHeight: 400, width: 0, height: 0 }
    const renderer = createRenderer(canvas as unknown as HTMLCanvasElement, baked, 'mobile')!
    renderer.draw(0)
    expect(canvas.width).toBe(600)

    renderer.reduceQuality()
    expect(canvas.width).toBe(600)

    renderer.draw(1)
    expect(canvas.width).toBeLessThan(600)
    // В тесте песчинок и так меньше предела, дальше их не убирают
    expect(render.mock.lastCall![1]).toBe(1)
  })

  it('мелкий песок включается, только пока сооружение стоит', () => {
    const canvas = { clientWidth: 600, clientHeight: 400, width: 0, height: 0 }
    const renderer = createRenderer(canvas as unknown as HTMLCanvasElement, baked, 'desktop')!
    const fine = bake()
    const [first, second] = MORPHS
    renderer.refine(fine)

    renderer.draw((first.from + first.until) / 2)
    expect(replace).not.toHaveBeenCalled()

    renderer.draw((first.until + second.from) / 2)
    renderer.draw((first.until + second.from) / 2)
    expect(replace).toHaveBeenCalledExactlyOnceWith(fine)
  })

  it('слабое устройство сразу получает облегчённую сцену', () => {
    expect(pickTier(1366, 8)).toBe('desktop')
    expect(pickTier(375, 8)).toBe('mobile')
    expect(pickTier(1366, 2)).toBe('weak')
    expect(pickTier(1366, 8, 2)).toBe('weak')
  })
})
