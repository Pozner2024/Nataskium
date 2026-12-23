import { describe, expect, it } from 'vitest'
import { CONTACT_MAP_HEIGHT, CONTACT_MAP_WIDTH, bakeContactMap, type ContactBody } from './contactMap'

const PIXELS_PER_UNIT = 32
const SAMPLE_STEP = 7

// Прямой расчёт по формуле: быстрый алгоритм обязан давать те же байты
function expectedShade(bodies: readonly ContactBody[], i: number, j: number): number {
  let shade = 0
  for (const { round, x, z, width, length } of bodies) {
    const cx = (x + 20) * PIXELS_PER_UNIT, cz = (z + length / 2) * PIXELS_PER_UNIT
    const rx = width / 2 * PIXELS_PER_UNIT, rz = length / 2 * PIXELS_PER_UNIT
    const span = 3 * PIXELS_PER_UNIT
    if (i < Math.floor(cx - rx - span) || i >= cx + rx + span || j < Math.floor(cz - rz - span) || j >= cz + rz + span) continue
    const dx = Math.abs(i + 0.5 - cx), dz = Math.abs(j + 0.5 - cz)
    const distance = round ? Math.hypot(dx, dz) - rx : Math.hypot(Math.max(0, dx - rx), Math.max(0, dz - rz))
    const d = Math.max(0, distance) / PIXELS_PER_UNIT
    shade = Math.max(shade, Math.round((0.63 * Math.exp(-d * 15) + 0.37 * Math.exp(-d * 1.74)) * 255))
  }
  return shade
}

describe('bakeContactMap', () => {
  it('совпадает с прямым расчётом для соседних, круглых и обрезанных краем зданий', () => {
    const bodies: ContactBody[] = [
      { round: false, x: -5.51, z: 8.35, width: 1.34, length: 1.34 },
      { round: false, x: -3.9, z: 9.1, width: 1.1, length: 2.6 },
      { round: true, x: 10.69, z: 11.58, width: 6.51, length: 6.51 },
      { round: false, x: 19.4, z: 14, width: 3, length: 3 },
    ]
    const map = bakeContactMap(bodies)
    const wrong: string[] = []
    for (let j = 100; j < 900; j += SAMPLE_STEP) {
      for (let i = 0; i < CONTACT_MAP_WIDTH; i += SAMPLE_STEP) {
        if (map[j * CONTACT_MAP_WIDTH + i] !== expectedShade(bodies, i, j)) wrong.push(`${i}:${j}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('без зданий карта пустая, здания дальше улицы не учитываются', () => {
    const map = bakeContactMap([{ round: false, x: 0, z: 129, width: 4, length: 4 }])
    expect(map).toHaveLength(CONTACT_MAP_WIDTH * CONTACT_MAP_HEIGHT)
    expect(map.some((shade) => shade > 0)).toBe(false)
  })
})
