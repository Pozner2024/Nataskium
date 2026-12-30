import { describe, expect, it } from 'vitest'
import { camera } from './camera'
import { tooth } from './gears'
import { aperture, BALANCE, balanceAngle, DURATION, IRIS, MODULE, PART_COUNT, parts, pitch, TAU, trainTime, wheelAngle, wheels, writePose, type Wheel } from './motion'

const pairs = wheels.flatMap(wheel => wheel.driver ? [[wheel.driver, wheel] as const] : [])
const CYCLE = 1 / BALANCE.hz
const SAMPLES = 96

// Длина луча до отрезка между двумя вершинами профиля, включая впадину до следующего зуба.
function radiusAt(teeth: number, light: boolean) {
  const points = tooth(teeth, light)
  const [root, start] = points[0]!
  const step = TAU / teeth
  points.push([root, start + step])
  return (angle: number) => {
    const ray = angle - Math.floor((angle - start) / step) * step
    const i = points.findIndex(([, a], index) => index > 0 && a >= ray)
    const [r, a] = points[i - 1]!
    const [s, b] = points[i]!
    return r * s * Math.sin(b - a) / (s * Math.sin(b - ray) + r * Math.sin(ray - a))
  }
}

// Проводим один зуб через всю зону контакта. Отрицательный зазор означает пересечение.
function clearance(a: Wheel, b: Wheel, light: boolean) {
  const profile = tooth(a.teeth, light)
  const radius = radiusAt(b.teeth, light)
  const distance = Math.hypot(a.x - b.x, a.y - b.y)
  const reach = Math.acos((distance - pitch(b.teeth) - MODULE) / (pitch(a.teeth) + MODULE)) + Math.PI / a.teeth
  let gap = Infinity
  for (let i = 0; i <= SAMPLES; i++) {
    const angle = reach * (2 * i / SAMPLES - 1)
    const opposite = (Math.PI - angle * a.teeth) / b.teeth
    for (const [r, offset] of profile) {
      const x = distance - r * Math.cos(angle + offset)
      const y = -r * Math.sin(angle + offset)
      gap = Math.min(gap, Math.hypot(x, y) - radius(Math.atan2(y, x) - opposite))
    }
  }
  return gap
}

describe('Механизм знаний', () => {
  it('внешние колёса идут в разные стороны, зуб всегда попадает во впадину', () => {
    expect(pairs.length).toBeGreaterThan(0)
    for (const [a, b] of pairs) {
      expect(a.z).toBe(b.z)
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(pitch(a.teeth) + pitch(b.teeth))
      expect(a.rate * b.rate).toBeLessThan(0)
      expect(a.rate * a.teeth).toBeCloseTo(-b.rate * b.teeth)
      const direction = Math.atan2(b.y - a.y, b.x - a.x)
      for (const time of [0, CYCLE / 8, DURATION]) {
        const t = trainTime(time)
        const phase = a.teeth * (direction - wheelAngle(a, t)) + b.teeth * (direction + Math.PI - wheelAngle(b, t))
        expect(Math.cos(phase)).toBeCloseTo(-1, 8)
      }
    }
  })

  it.each([true, false])('у профилей остаётся рабочий зазор, облегчённый режим %s', (light) => {
    for (const [a, b] of pairs) {
      const gap = Math.min(clearance(a, b, light), clearance(b, a, light))
      expect(gap).toBeGreaterThan(0)
      expect(gap).toBeLessThan(MODULE)
    }
  })

  it('несцепленные колёса одного яруса не касаются друг друга', () => {
    wheels.forEach((a, i) => {
      for (const b of wheels.slice(i + 1)) {
        if (a.z !== b.z || a.driver === b || b.driver === a) continue
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(pitch(a.teeth) + pitch(b.teeth) + 2 * MODULE)
      }
    })
  })

  it('оси неподвижны, поворот в кадре не зависит от пропущенных кадров', () => {
    const pose = new Float32Array(PART_COUNT * 4)
    for (const time of [DURATION, 0, CYCLE / 8]) {
      writePose(pose, time)
      wheels.forEach((wheel, i) => {
        const offset = (parts.firstWheel + i) * 4
        const angle = wheelAngle(wheel, trainTime(time))
        expect(pose[offset]).toBeCloseTo(wheel.x)
        expect(pose[offset + 1]).toBeCloseTo(wheel.y)
        expect(pose[offset + 2]).toBeCloseTo(Math.cos(angle))
        expect(pose[offset + 3]).toBeCloseTo(Math.sin(angle))
      })
    }
  })

  it('баланс возвращается через равновесие, передача сохраняет направление', () => {
    const swing = balanceAngle(CYCLE / 4)
    expect(Math.abs(swing)).toBeGreaterThan(0)
    expect(balanceAngle(CYCLE / 2)).toBeCloseTo(0)
    expect(balanceAngle(3 * CYCLE / 4)).toBeCloseTo(-swing)
    expect(balanceAngle(CYCLE)).toBeCloseTo(0)
    for (let i = 1; i <= SAMPLES; i++) {
      expect(trainTime(CYCLE * i / SAMPLES)).toBeGreaterThan(trainTime(CYCLE * (i - 1) / SAMPLES))
    }
  })

  it('диафрагма раскрывается без обратного хода и освобождает все углы кадра', () => {
    expect(aperture(0)).toBe(0)
    for (let i = 1; i <= SAMPLES; i++) {
      expect(aperture(DURATION * i / SAMPLES)).toBeGreaterThanOrEqual(aperture(DURATION * (i - 1) / SAMPLES))
    }
    for (const aspect of [375 / 812, 3 / 4, 1, 16 / 9, 21 / 9, 3, 1 / 3]) {
      const frame = camera(DURATION, aspect)
      expect(frame.fz).toBeCloseTo(-1)
      const offset = Math.hypot(frame.x - IRIS.x, frame.y - IRIS.y)
      const corner = (frame.z - IRIS.z) * Math.hypot(frame.halfWidth, frame.halfHeight)
      expect(corner).toBeGreaterThan(0)
      expect(offset + corner).toBeLessThan(aperture(DURATION))
    }
  })
})
