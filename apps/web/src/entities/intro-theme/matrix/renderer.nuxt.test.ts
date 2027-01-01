import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer } from './renderer'

const SLOW_FRAME_SECONDS = 0.06
let size = { width: 390, height: 550 }

// Нужны только размеры холста: остальные вызовы видеокарты ничего не делают
function createContext() {
  return new Proxy({}, {
    get: (_target, key) => () => key !== 'isContextLost' && {},
  })
}

function createCanvas() {
  const canvas = document.createElement('canvas')
  Object.defineProperties(canvas, {
    clientWidth: { get: () => size.width },
    clientHeight: { get: () => size.height },
  })
  return canvas
}

describe('Матрица: размер холста', () => {
  beforeEach(() => {
    size = { width: 390, height: 550 }
    vi.stubGlobal('devicePixelRatio', 3)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => createContext() as never)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('панель браузера меняет размер — холст ждёт отрисовки и не теряет чёткость', () => {
    const canvas = createCanvas()
    const city = createRenderer(canvas)!
    city.draw(0)
    for (let i = 1; i <= 8; i++) {
      size.height += 5
      const before = canvas.height
      city.resize()
      expect(canvas.height).toBe(before)
      city.draw(i * SLOW_FRAME_SECONDS)
    }
    expect(canvas.width).toBe(585)
    expect(canvas.height).toBe(885)
  })

  it('видеокарта не успевает — холст становится меньше', () => {
    const canvas = createCanvas()
    const city = createRenderer(canvas)!
    for (let i = 0; i <= 5; i++) city.draw(i * SLOW_FRAME_SECONDS)
    expect(canvas.width).toBeLessThan(585)
  })

  it('слабый GPU выбирает компактную геометрию даже в ландшафте с восьмью ядрами', () => {
    size = { width: 900, height: 600 }
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
    const bufferData = vi.fn()
    function context(name: string) {
      return new Proxy({}, { get: (_target, key) => {
        if (key === 'getParameter') return () => name
        if (key === 'getExtension') return () => null
        if (key === 'bufferData') return bufferData
        if (key === 'isContextLost') return () => false
        return () => ({})
      } })
    }
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => context('Apple GPU') as never)
    const desktop = createRenderer(createCanvas())!
    const full = bufferData.mock.calls.at(-1)![1] as Float32Array
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => context('Adreno (TM) 610') as never)
    const phone = createCanvas()
    const weak = createRenderer(phone)!
    const compact = bufferData.mock.calls.at(-1)![1] as Float32Array
    expect(desktop.weak).toBe(false)
    expect(weak.weak).toBe(true)
    expect(compact.length).toBeLessThan(full.length)
    expect(phone.width * phone.height).toBeLessThan(301_000)
    desktop.dispose()
    weak.dispose()
  })

  it('прогрев ожидает очередь из трёх кадров один раз', () => {
    const readPixels = vi.fn()
    const context = new Proxy({}, { get: (_target, key) => {
      if (key === 'readPixels') return readPixels
      if (key === 'getExtension') return () => null
      if (key === 'getParameter') return () => 'Apple GPU'
      if (key === 'isContextLost') return () => false
      return () => ({})
    } })
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => context as never)
    const city = createRenderer(createCanvas())!
    city.rehearse()
    expect(readPixels).toHaveBeenCalledOnce()
    city.dispose()
  })
})
