import { afterEach, describe, expect, it, vi } from 'vitest'
import { createProbabilityRenderer, PROBABILITY_INTRO_SECONDS } from './renderer'

// Видеокарта понарошку: любой вызов удаётся
function mockCanvas(renderer = 'Apple GPU') {
  const sources: string[] = []
  const methods: Record<string, (...args: never[]) => unknown> = {
    isContextLost: () => false,
    getProgramParameter: () => true,
    getExtension: () => null,
    getParameter: () => renderer,
    shaderSource: (_shader: unknown, source: string) => sources.push(source),
  }
  const gl = new Proxy({}, { get: (_target, key: string) => methods[key] ?? (/^[A-Z]/.test(key) ? key : () => ({})) })
  const canvas = document.createElement('canvas')
  const getContext = vi.fn(() => gl)
  canvas.getContext = getContext as unknown as typeof canvas.getContext
  canvas.getBoundingClientRect = () => ({ width: 390, height: 700 }) as DOMRect
  return { canvas, sources, getContext }
}

afterEach(() => vi.unstubAllGlobals())

describe('рендерер «Теории вероятностей»', () => {
  it('палитра фиксирована при сборке программ, буфер глубины для плоских слоёв не нужен', () => {
    const { canvas, sources, getContext } = mockCanvas()
    const renderer = createProbabilityRenderer(canvas, 'light')!
    expect(getContext).toHaveBeenCalledWith('webgl2', { alpha: false, antialias: false, depth: false })
    expect(sources).toHaveLength(6)
    expect(sources.every((source) => source.includes('#define DARK_THEME 0'))).toBe(true)
    renderer.dispose()
  })

  it('медленные кадры снижают чёткость до половины, последний кадр снова чёткий', () => {
    const { canvas } = mockCanvas()
    const renderer = createProbabilityRenderer(canvas, 'light')!
    const sharp = canvas.width
    renderer.draw(1)
    for (let i = 1; i <= 25; i++) renderer.draw(1 + i * 0.06)
    expect(canvas.width).toBe(Math.round(sharp / 2))
    renderer.draw(PROBABILITY_INTRO_SECONDS)
    expect(canvas.width).toBe(sharp)
    renderer.dispose()
  })

  it('ровные 30 кадров чёткость не меняют', () => {
    const { canvas } = mockCanvas()
    const renderer = createProbabilityRenderer(canvas, 'light')!
    const sharp = canvas.width
    for (let i = 0; i < 270; i++) renderer.draw(i / 30)
    expect(canvas.width).toBe(sharp)
    renderer.dispose()
  })

  it.each([
    ['телефон', 390, 'Apple GPU', true],
    ['низкое окно ноутбука', 650, 'NVIDIA', false],
    ['планшет со слабой видеокартой', 800, 'Adreno (TM) 610', true],
  ])('%s: упрощённый расчёт цвета — %s', (_name, side, gpu, isSimple) => {
    vi.stubGlobal('innerWidth', 1366)
    vi.stubGlobal('innerHeight', side)
    const { canvas, sources } = mockCanvas(gpu)
    createProbabilityRenderer(canvas, 'light')!.dispose()
    expect(sources.every((source) => source.includes('#define SHADE_ONCE') === isSimple)).toBe(true)
  })
})
