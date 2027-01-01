import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createNatureOfLightRenderer } from './renderer'

// Видеокарта понарошку: любой вызов удаётся, кадр готов сразу. Считаются только проходы рисования
function mockCanvas(loseAfterDraws = Infinity) {
  const gpu = { draws: 0 }
  const isLost = () => gpu.draws >= loseAfterDraws
  const methods: Record<string, (...args: never[]) => unknown> = {
    isContextLost: isLost,
    drawArrays: () => gpu.draws++,
    getProgramParameter: () => true,
    getSyncParameter: () => 'SIGNALED',
    getExtension: (name: string) => (name === 'KHR_parallel_shader_compile' ? null : { loseContext: () => {} }),
  }
  const gl = new Proxy({}, { get: (_target, key: string) => (key === 'SIGNALED' ? 'SIGNALED' : methods[key] ?? (/^[A-Z]/.test(key) ? key : () => ({}))) })
  const canvas = document.createElement('canvas')
  canvas.getContext = (() => gl) as unknown as typeof canvas.getContext
  canvas.getBoundingClientRect = () => ({ width: 1280, height: 720 }) as DOMRect
  return { canvas, gpu }
}

// Грубый кадр, растяжка ровных мест, подробные края, обработка
const PASSES_PER_FRAME = 4

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('рендерер «Природы света»', () => {
  it('контекст потерян на пробных кадрах: рендерера нет, сцена покажет готовый кадр', async () => {
    const { canvas } = mockCanvas(PASSES_PER_FRAME)
    expect(await createNatureOfLightRenderer(canvas)).toBeNull()
  })

  it('долгая сборка шейдеров в первом кадре не снижает чёткость', async () => {
    const quick = mockCanvas()
    const slow = mockCanvas()
    const gl = slow.canvas.getContext('webgl2')!
    const draw = gl.drawArrays
    slow.canvas.getContext = (() => new Proxy(gl, {
      get: (target, key: keyof WebGL2RenderingContext) => key !== 'drawArrays' ? target[key] : (...args: Parameters<typeof draw>) => {
        if (slow.gpu.draws === 0) vi.advanceTimersByTime(900)
        return draw(...args)
      },
    })) as unknown as typeof slow.canvas.getContext
    const renderers = [await createNatureOfLightRenderer(quick.canvas), await createNatureOfLightRenderer(slow.canvas)]
    expect(slow.canvas.width).toBe(quick.canvas.width)
    renderers.forEach((renderer) => renderer!.dispose())
  })

  it.each([[60, 60], [90, 45], [120, 60]])('быстрая видеокарта, экран %i Гц: ровно %i к/с до конца', async (rate, expected) => {
    const { canvas, gpu } = mockCanvas()
    const renderer = (await createNatureOfLightRenderer(canvas))!
    const drawnIn = (from: number, seconds: number) => {
      const before = gpu.draws
      for (let index = 0; index < rate * seconds; index++) {
        vi.advanceTimersByTime(1000 / rate)
        renderer.render(from + index / rate)
      }
      return (gpu.draws - before) / PASSES_PER_FRAME
    }
    drawnIn(0, 1)
    expect(Math.abs(drawnIn(1, 1) - expected)).toBeLessThanOrEqual(1)
    expect(Math.abs(drawnIn(5, 1) - expected)).toBeLessThanOrEqual(1)
    renderer.dispose()
  })

  it('не успевает: сначала снижается лишняя плотность, 60 к/с остаются', async () => {
    vi.stubGlobal('devicePixelRatio', 2)
    const { canvas, gpu } = mockCanvas()
    const renderer = (await createNatureOfLightRenderer(canvas))!
    const sharp = canvas.width
    let second = 0
    const play = (frames: number, interval: number) => {
      const before = gpu.draws
      for (let index = 0; index < frames; index++) {
        vi.advanceTimersByTime(interval)
        second += interval / 1000
        renderer.render(second)
      }
      return (gpu.draws - before) / PASSES_PER_FRAME
    }
    play(8, 30)
    expect(canvas.width).toBeLessThan(sharp)
    expect(play(60, 1000 / 60)).toBeGreaterThanOrEqual(58)
    renderer.dispose()
    vi.unstubAllGlobals()
  })
})
