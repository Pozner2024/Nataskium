import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRenderer } from './renderer'

// Даже у большого экрана и быстрого процессора может быть слабая видеокарта.
vi.mock('../stage/device', async (original) => ({
  ...await original<typeof import('../stage/device')>(),
  isLightDevice: () => false,
}))

function open(gpu: string) {
  const bufferData = vi.fn()
  const methods: Record<string, unknown> = {
    getParameter: () => gpu,
    getExtension: () => null,
    getProgramParameter: () => true,
    isContextLost: () => false,
    bufferData,
  }
  const gl = new Proxy(methods, {
    get: (target, key: string) => target[key] ?? (/^[A-Z]/.test(key) ? key : () => ({})),
  })
  const canvas = document.createElement('canvas')
  canvas.getContext = (() => gl) as unknown as typeof canvas.getContext
  Object.defineProperties(canvas, { clientWidth: { value: 1366 }, clientHeight: { value: 900 } })
  return { canvas, bufferData, renderer: createRenderer(canvas)! }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('«Вселенная»: начальное качество на широком экране', () => {
  it('слабая видеокарта сразу уменьшает разрешение и число частиц, обычная сохраняет исходное качество', async () => {
    vi.stubGlobal('devicePixelRatio', 2)
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue(undefined)
    const weak = open('Adreno (TM) 610')
    const strong = open('Apple GPU')
    await Promise.all([weak.renderer.ready, strong.renderer.ready])
    weak.renderer.resize()
    strong.renderer.resize()
    expect(weak.canvas.width * weak.canvas.height).toBeLessThan(362000)
    expect(strong.canvas.width * strong.canvas.height).toBeGreaterThan(1440000)
    const weakData = weak.bufferData.mock.calls[0]?.[1] as Float32Array
    const strongData = strong.bufferData.mock.calls[0]?.[1] as Float32Array
    expect((strongData.length - weakData.length) / 8).toBe(2800)
    weak.renderer.dispose()
    strong.renderer.dispose()
  })
})
