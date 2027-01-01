import { afterEach, describe, expect, it, vi } from 'vitest'
import { createClockwork, makeApertures } from './clockwork'

const WIDTH = 1672
const HEIGHT = 941
const W = Math.ceil(WIDTH / 2)
const H = Math.ceil(HEIGHT / 2)
const pixels = [
  { x: 80, y: 300, rgb: [100, 70, 50] },
  { x: 146, y: 205, rgb: [100, 100, 100] },
  { x: 750, y: 80, rgb: [100, 70, 50] },
  { x: 712, y: 300, rgb: [100, 70, 50] },
]

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Механизм знаний: маски колёс', () => {
  it('читает ровно нужные прямоугольники, сохраняет глобальные координаты и запас маски', () => {
    vi.stubGlobal('Path2D', function () { return {} })
    let index = 0
    const getImageData = vi.fn((x: number, y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4)
      if (index === 0) {
        for (const point of pixels) data.set([...point.rgb, 255], (point.y * width + point.x) * 4)
      } else {
        const point = pixels[index - 1]!
        const offset = ((point.y - y) * width + point.x - x) * 4
        data[offset + 3] = 255
      }
      index++
      return { data }
    })
    const ctx = {
      drawImage: vi.fn(), getImageData, clearRect: vi.fn(), save: vi.fn(), scale: vi.fn(),
      fill: vi.fn(), stroke: vi.fn(), restore: vi.fn(), lineWidth: 0,
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const result = makeApertures(WIDTH, HEIGHT, document.createElement('img'))!
    expect(getImageData.mock.calls).toEqual([
      [0, 0, W, H], [0, 183, 221, 288], [16, 112, 173, 178], [579, 0, 230, 274], [672, 231, 85, 123],
    ])
    expect(result.width).toBe(W)
    expect(result.height).toBe(H)
    for (const [channel, point] of pixels.entries()) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) expect(result.pixels[((point.y + dy) * W + point.x + dx) * 4 + channel]).toBe(255)
      }
      expect(result.pixels[(point.y * W + point.x + 3) * 4 + channel]).toBe(0)
    }
  })

  it('при reduced motion не начинает GPU-подготовку реакции', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const canvas = document.createElement('canvas')
    const context = vi.spyOn(canvas, 'getContext')
    const clockwork = createClockwork(canvas, document.createElement('img'))
    clockwork.answer()
    clockwork.dispose()
    expect(context).not.toHaveBeenCalled()
  })
})
