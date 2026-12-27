import { describe, expect, it } from 'vitest'
import { BALL, LENS, MILESTONES, MIRROR, OUTPUT, PRISM_CORNERS, RED, SOURCE_DIRECTION, VIOLET, crownIndex, flintIndex, reflect, refract, tracePath, type Vec2 } from './optics'

const DEGREE = Math.PI / 180
const STEPS = 60
const WAVELENGTHS = Array.from({ length: STEPS + 1 }, (_, i) => VIOLET + ((RED - VIOLET) * i) / STEPS)
// Допуск сборки: 0,1° и толщина тонкого луча
const ANGLE_TOLERANCE = 0.1
const SHIFT_TOLERANCE = 0.05

const angle = ([x, z]: Vec2) => Math.atan2(z, x) / DEGREE
const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0]
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1]

function normal(from: Vec2, to: Vec2): Vec2 {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  return [(to[1] - from[1]) / length, (from[0] - to[0]) / length]
}

describe('оптика интро «Природа света»', () => {
  it('угол падения на зеркало равен углу отражения, лучи по разные стороны нормали', () => {
    const { directions } = tracePath(0.55)
    const incidence = Math.acos(-dot(SOURCE_DIRECTION, MIRROR.normal))
    const reflection = Math.acos(dot(directions[1]!, MIRROR.normal))
    expect(reflection).toBeCloseTo(incidence, 10)
    expect(cross(SOURCE_DIRECTION, MIRROR.normal)).toBeCloseTo(cross(directions[1]!, MIRROR.normal), 10)
    expect(reflect([1, 0], [-1, 0])[0]).toBe(-1)
  })

  it('на каждой преломляющей грани выполняется закон Снеллиуса', () => {
    const [apex, entry, exit] = PRISM_CORNERS
    const flip = ([x, z]: Vec2): Vec2 => [-x, z]
    const entryNormal = normal(apex, entry)
    const exitNormal = normal(apex, exit)
    for (const wavelength of WAVELENGTHS) {
      const { points, directions } = tracePath(wavelength)
      const flint = flintIndex(wavelength)
      const crown = crownIndex(wavelength)
      const lensNormal = (point: Vec2, side: number): Vec2 => [
        (point[0] + side * (LENS.radius - LENS.thickness / 2)) / LENS.radius,
        (point[1] - LENS.center) / LENS.radius,
      ]
      const surfaces: [number, Vec2, number, number][] = [
        [2, entryNormal, 1, flint],
        [3, exitNormal, flint, 1],
        [4, lensNormal(points[4]!, -1), 1, crown],
        [5, lensNormal(points[5]!, 1), crown, 1],
        [6, flip(exitNormal), 1, flint],
        [7, flip(entryNormal), flint, 1],
      ]
      for (const [index, surface, before, after] of surfaces) {
        expect(after * cross(directions[index]!, surface)).toBeCloseTo(before * cross(directions[index - 1]!, surface), 9)
        expect(Math.hypot(...surface)).toBeCloseTo(1, 9)
      }
    }
  })

  it('в однородной среде лучи прямые', () => {
    for (const wavelength of WAVELENGTHS) {
      const { points, directions } = tracePath(wavelength)
      points.slice(1).forEach((point, i) => {
        const step: Vec2 = [point[0] - points[i]![0], point[1] - points[i]![1]]
        expect(cross(step, directions[i]!)).toBeCloseTo(0, 9)
        expect(dot(step, directions[i]!)).toBeGreaterThan(0)
      })
    }
  })

  it('показатель преломления растёт к фиолетовому, и фиолетовый отклоняется сильнее красного', () => {
    const deviation = (wavelength: number) => {
      const { directions } = tracePath(wavelength)
      return Math.acos(dot(directions[1]!, directions[3]!))
    }
    WAVELENGTHS.slice(1).forEach((wavelength, i) => {
      expect(flintIndex(wavelength)).toBeLessThan(flintIndex(WAVELENGTHS[i]!))
      expect(crownIndex(wavelength)).toBeLessThan(crownIndex(WAVELENGTHS[i]!))
      expect(deviation(wavelength)).toBeLessThan(deviation(WAVELENGTHS[i]!))
    })
    expect((deviation(VIOLET) - deviation(RED)) / DEGREE).toBeGreaterThan(8)
  })

  it('после линзы и второй призмы все цвета снова идут одним лучом', () => {
    for (const wavelength of WAVELENGTHS) {
      const { points, directions } = tracePath(wavelength)
      expect(Math.abs(angle(directions[7]!) - angle(OUTPUT.direction))).toBeLessThan(ANGLE_TOLERANCE)
      expect(Math.hypot(points[7]![0] - OUTPUT.point[0], points[7]![1] - OUTPUT.point[1])).toBeLessThan(SHIFT_TOLERANCE)
    }
  })

  it('без линзы вторая призма веер не собирает', () => {
    const [apex, entry, exit] = PRISM_CORNERS
    const flip = ([x, z]: Vec2): Vec2 => [-x, z]
    const near = normal(flip(apex), flip(exit))
    const far = normal(flip(apex), flip(entry))
    const [violet, red] = [VIOLET, RED].map((wavelength) => {
      const n = flintIndex(wavelength)
      return angle(refract(refract(tracePath(wavelength).directions[3]!, near, 1, n)!, far, n, 1)!)
    })
    expect(Math.abs(violet! - red!)).toBeGreaterThan(3)
  })

  it('слишком пологий луч отражается внутри стекла полностью', () => {
    expect(refract([Math.sin(60 * DEGREE), Math.cos(60 * DEGREE)], [0, 1], 1.77, 1)).toBeNull()
  })

  it('шариковая линза собирает луч сразу за собой, дальше он расходится', () => {
    expect(BALL.focus).toBeGreaterThan(BALL.radius)
    expect(BALL.focus).toBeLessThan(BALL.radius * 2)
    expect(BALL.spread / DEGREE).toBeGreaterThan(10)
  })

  it('этапы пути идут по порядку', () => {
    const lengths = Object.values(MILESTONES)
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b))
  })
})
