import { describe, expect, it } from 'vitest'
import { dot, type Vector } from './math'
import { activityCamera, motion } from './motion'

const SCREENS = [[1280, 720], [390, 844], [768, 1024]] as const
const FRAME = 1 / 60
const FRAMES = Math.floor(motion.duration / FRAME)

function distance(a: Vector, b: Vector): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function shotAt(playbackTime: number, width: number, height: number) {
  return activityCamera(motion.sourceTime(playbackTime), width, height, playbackTime)
}

// Точка сцены на экране: -1…1 по обеим осям — внутри кадра
function project(point: Vector, width: number, height: number) {
  const { eye, forward, right, up, lens } = shotAt(motion.duration, width, height)
  const away: Vector = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]]
  const depth = dot(away, forward)
  return { x: (dot(away, right) * lens * height) / width / depth, y: (dot(away, up) * lens) / depth, depth }
}

describe('время сцены', () => {
  it('идёт только вперёд, от начала до конца', () => {
    let previous = motion.sourceTime(0)
    expect(previous).toBe(0)
    for (let i = 1; i <= FRAMES; i++) {
      const next = motion.sourceTime(i * FRAME)
      expect(next).toBeGreaterThan(previous)
      previous = next
    }
    expect(motion.sourceTime(motion.duration)).toBeCloseTo(motion.sourceDuration, 6)
  })

  it('за пределами показа стоит на краю', () => {
    expect(motion.sourceTime(-1)).toBe(0)
    expect(motion.sourceTime(motion.duration + 5)).toBe(motion.sourceTime(motion.duration))
  })

  it('меняет скорость без рывка', () => {
    const speed = (t: number) => (motion.sourceTime(t + FRAME) - motion.sourceTime(t)) / FRAME
    for (let i = 1; i < FRAMES - 1; i++) expect(Math.abs(speed(i * FRAME) - speed((i - 1) * FRAME))).toBeLessThan(0.03)
  })
})

describe.each(SCREENS)('путь на экране %i×%i', (width, height) => {
  it('камера и бабочка двигаются без скачков', () => {
    let previous = shotAt(0, width, height)
    for (let i = 1; i <= FRAMES; i++) {
      const next = shotAt(i * FRAME, width, height)
      expect(distance(next.eye, previous.eye)).toBeLessThan(0.12)
      expect(distance(next.bug, previous.bug)).toBeLessThan(0.08)
      expect(distance(next.forward, previous.forward)).toBeLessThan(0.08)
      expect(Math.abs(next.lens - previous.lens)).toBeLessThan(0.05)
      previous = next
    }
  })

  it('бабочка садится на страницу, крылья раскрыты и напечатаны', () => {
    const { bug, amplitude, air, print } = shotAt(motion.duration, width, height)
    const { x, z, leaf, depth, top } = motion.spread
    expect(bug[0]).toBeGreaterThan(x)
    expect(bug[0]).toBeLessThan(x + leaf)
    expect(Math.abs(bug[2] - z)).toBeLessThan(depth / 2)
    expect(bug[1]).toBeCloseTo(top, 2)
    expect(amplitude).toBeCloseTo(0, 6)
    expect(air).toBeCloseTo(0, 6)
    expect(print).toBeCloseTo(1, 6)
  })

  it('в последнем кадре камера смотрит на разворот, бабочка видна', () => {
    const { forward, bug } = shotAt(motion.duration, width, height)
    expect(forward[1]).toBeLessThan(-0.99)
    const { x, y, depth } = project(bug, width, height)
    expect(depth).toBeGreaterThan(0)
    expect(Math.abs(x)).toBeLessThan(1)
    expect(Math.abs(y)).toBeLessThan(1)
  })
})
