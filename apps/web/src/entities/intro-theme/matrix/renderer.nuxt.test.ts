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
})
