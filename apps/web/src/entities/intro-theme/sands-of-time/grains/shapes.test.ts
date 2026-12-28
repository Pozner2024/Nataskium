import { describe, expect, it } from 'vitest'
import { cameraAt } from './camera'
import { photograph } from './light'
import { buildMonument, MONUMENTS } from './shapes'
import { nearDunes } from './terrain'

const QUALITY = { width: 240, height: 135, sun: 2, sky: 8, sunMap: 256, skyMap: 64 }

describe('«Пески времени» кодом: постройки', () => {
  const ground = nearDunes(80, 70)
  const shots = MONUMENTS.map((name) => photograph(buildMonument(name), ground, cameraAt(0), QUALITY))

  it.each(MONUMENTS.map((name, i) => [name, i] as const))('%s видна камере, песчинки лежат внутри сцены', (_, i) => {
    const { count, positions } = shots[i]!
    expect(count).toBeGreaterThan(QUALITY.width * QUALITY.height * 0.08)
    for (const value of positions) expect(Math.abs(value)).toBeLessThan(20)
  })

  it('освещённая сторона пирамиды светлее теневой', () => {
    const { count, positions, colors } = shots[0]!
    const sides = { lit: [0, 0], shaded: [0, 0] }
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [positions[i * 3]! + 0.8, positions[i * 3 + 1]! - 6, positions[i * 3 + 2]!]
      if (z < 4) continue
      const side = -y > Math.abs(x) ? sides.lit : sides.shaded
      side[0]! += colors[i * 3]!
      side[1]!++
    }
    expect(sides.lit[1]).toBeGreaterThan(0)
    expect(sides.shaded[1]).toBeGreaterThan(0)
    expect(sides.lit[0]! / sides.lit[1]!).toBeGreaterThan(1.3 * (sides.shaded[0]! / sides.shaded[1]!))
  })
})
