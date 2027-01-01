import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createNatureOfLightRenderer } from './renderer'

// Видеокарта понарошку: любой вызов удаётся, кадр готов сразу. Считаются только проходы рисования
function mockCanvas(loseAfterDraws = Infinity, name = 'Hardware renderer', complete = true) {
  const gpu = { draws: 0, release: vi.fn(), deleteProgram: vi.fn() }
  const isLost = () => gpu.draws >= loseAfterDraws
  const methods: Record<string, (...args: never[]) => unknown> = {
    isContextLost: isLost,
    drawArrays: () => gpu.draws++,
    getParameter: () => name,
    getProgramParameter: () => true,
    getSyncParameter: () => complete ? 'SIGNALED' : 'PENDING',
    getExtension: (extension: string) => (extension === 'KHR_parallel_shader_compile' ? null : { loseContext: gpu.release }),
    deleteProgram: gpu.deleteProgram,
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

  it('слабый Adreno: только две пробы и первый кадр, затем 30 к/с', async () => {
    const { canvas, gpu } = mockCanvas(Infinity, 'Adreno (TM) 610')
    const renderer = (await createNatureOfLightRenderer(canvas))!
    expect(gpu.draws).toBe(3 * PASSES_PER_FRAME)
    const before = gpu.draws
    for (let index = 0; index < 60; index++) {
      vi.advanceTimersByTime(1000 / 60)
      renderer.render(index / 60)
    }
    expect(Math.abs((gpu.draws - before) / PASSES_PER_FRAME - 30)).toBeLessThanOrEqual(1)
    renderer.dispose()
  })

  it('программный WebGL не компилирует сцену и освобождает контекст', async () => {
    const { canvas, gpu } = mockCanvas(Infinity, 'SwiftShader')
    expect(await createNatureOfLightRenderer(canvas)).toBeNull()
    expect(gpu.draws).toBe(0)
    expect(gpu.release).toHaveBeenCalledOnce()
  })

  it('пропуск во время пробного кадра сразу освобождает ресурсы, второй пробы нет', async () => {
    const { canvas, gpu } = mockCanvas(Infinity, 'Adreno (TM) 610', false)
    const controller = new AbortController()
    const loading = createNatureOfLightRenderer(canvas, 0, controller.signal)
    await vi.waitFor(() => expect(gpu.draws).toBe(PASSES_PER_FRAME))
    controller.abort()
    expect(gpu.release).toHaveBeenCalledOnce()
    expect(await loading).toBeNull()
    expect(gpu.draws).toBe(PASSES_PER_FRAME)
    expect(gpu.deleteProgram).toHaveBeenCalledTimes(3)
  })

  it('пробные кадры не уложились в предел: интро идёт в самом лёгком виде, а не пропускается', async () => {
    const quick = mockCanvas(Infinity, 'Adreno (TM) 610')
    const slow = mockCanvas(Infinity, 'Adreno (TM) 610')
    const gl = slow.canvas.getContext('webgl2')!
    slow.canvas.getContext = (() => new Proxy(gl, {
      get: (target, key: keyof WebGL2RenderingContext) => key !== 'getSyncParameter' ? target[key] : () => {
        vi.advanceTimersByTime(1000)
        return 'PENDING'
      },
    })) as unknown as typeof slow.canvas.getContext
    const renderers = [await createNatureOfLightRenderer(quick.canvas), await createNatureOfLightRenderer(slow.canvas)]
    expect(renderers[1]).not.toBeNull()
    expect(slow.canvas.width).toBeLessThan(quick.canvas.width)
    renderers.forEach((renderer) => renderer!.dispose())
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
