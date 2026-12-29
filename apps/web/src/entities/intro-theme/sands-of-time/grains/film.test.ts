import { describe, expect, it } from 'vitest'
import { cameraAt } from './camera'
import { capture, develop, type Photo } from './film'
import { buildMonument } from './shapes'
import { nearDunes } from './terrain'

const SIZE = { width: 160, height: 90 }

// Снимок-шкала: красный — столбец, зелёный — строка сверху вниз
function scale(width: number, height: number): Photo {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set([((i % width) / width) * 255, (Math.floor(i / width) / height) * 255, 0, 255], i * 4)
  return { width, height, data }
}

describe('«Пески времени» кодом: цвет из снимка света', () => {
  const solid = buildMonument('temple')
  const ground = nearDunes(80, 70)

  it.each([[320, 180], [160, 90], [100, 56]])('точка берёт цвет своего места на снимке %i×%i', (width, height) => {
    const { pixels } = capture(solid, ground, cameraAt(0), SIZE)
    const { count, colors } = develop(solid, ground, cameraAt(0), SIZE, scale(width, height))
    expect(count).toBe(pixels.length)
    const step = 255 / Math.min(height, SIZE.height) + 1
    for (let i = 0; i < count; i++) {
      const fromTop = SIZE.height - 1 - Math.floor(pixels[i]! / SIZE.width)
      expect(Math.abs(colors[i * 3]! - ((pixels[i]! % SIZE.width) / SIZE.width) * 255)).toBeLessThan(step)
      expect(Math.abs(colors[i * 3 + 1]! - (fromTop / SIZE.height) * 255)).toBeLessThan(step)
    }
  })
})
