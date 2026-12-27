import { describe, expect, it } from 'vitest'
import { BEAM_HEIGHT, EVENTS, NATURE_OF_LIGHT_SECONDS, createMotion, type Frame, type Vec3 } from './motion'
import { BALL, LENS, MILESTONES, MIRROR, PRISM_CORNERS, SCREEN_CENTER, tracePath, type Vec2 } from './optics'

const STEP = 0.01
// Размер сцены: телефон, планшет (окно 4:3), компьютер, телефон на боку
const SIZES: [number, number][] = [[375, 740], [736, 552], [1286, 723], [1920, 1080], [844, 326], [667, 311]]
const times = Array.from({ length: Math.round(NATURE_OF_LIGHT_SECONDS / STEP) + 1 }, (_, i) => i * STEP)
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: Vec3): Vec3 => v.map((value) => value / Math.hypot(...v)) as Vec3

// Точка схемы на экране, доли половины кадра
function project([x, z]: Vec2, frame: Frame, ratio: number): [number, number] {
  const forward = unit(minus(frame.target, frame.position))
  const right = unit(cross(forward, [0, 1, 0]))
  const ray = minus([x, BEAM_HEIGHT, z], frame.position)
  const depth = dot(ray, forward) * frame.lens
  expect(depth).toBeGreaterThan(0)
  return [dot(ray, right) / depth / ratio, dot(ray, cross(right, forward)) / depth]
}

describe('движение интро «Природа света»', () => {
  it('длится 6–8 секунд', () => {
    expect(NATURE_OF_LIGHT_SECONDS).toBeGreaterThanOrEqual(6)
    expect(NATURE_OF_LIGHT_SECONDS).toBeLessThanOrEqual(8)
  })

  it.each(SIZES)('камера движется без скачков положения и скорости (%i×%i)', (width, height) => {
    const frames = times.map(createMotion(width / height))
    for (const key of ['position', 'target'] as const) {
      const speeds = frames.slice(1).map((frame, i) => minus(frame[key], frames[i]![key]).map((value) => value / STEP) as Vec3)
      for (const speed of speeds) expect(Math.hypot(...speed)).toBeLessThan(10)
      speeds.slice(1).forEach((speed, i) => expect(Math.hypot(...minus(speed, speeds[i]!))).toBeLessThan(1))
    }
    for (const { position } of frames) expect(position[1]).toBeGreaterThan(0.5)
  })

  it('свет идёт только вперёд и доходит до экрана, экран разгорается монотонно до полной яркости', () => {
    const frames = times.map(createMotion(16 / 9))
    frames.slice(1).forEach((frame, i) => {
      expect(frame.front).toBeGreaterThan(frames[i]!.front)
      expect(frame.glow).toBeGreaterThanOrEqual(frames[i]!.glow)
      expect(frame.glow - frames[i]!.glow).toBeLessThan(0.02)
    })
    const last = frames[frames.length - 1]!
    expect([last.glow, last.settle]).toEqual([1, 1])
    expect(last.front).toBeGreaterThanOrEqual(MILESTONES.screen)
  })

  it('луч не замедляется и не дёргается: скорость меняется плавно и не падает ниже половины средней', () => {
    const frames = times.filter((time) => time >= 0.3 && time <= EVENTS.ball).map(createMotion(16 / 9))
    const speeds = frames.slice(1).map((frame, i) => (frame.front - frames[i]!.front) / STEP)
    const average = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
    expect(Math.min(...speeds)).toBeGreaterThan(average / 2)
    expect(Math.max(...speeds)).toBeLessThan(average * 2)
    speeds.slice(1).forEach((speed, i) => expect(Math.abs(speed - speeds[i]!)).toBeLessThan(average * 0.1))
  })

  it('звук и свет совпадают: в секунду события луч стоит у своего прибора', () => {
    const motion = createMotion(16 / 9)
    for (const key of ['mirror', 'prismIn', 'prismOut', 'lensIn', 'lensOut', 'secondIn', 'secondOut', 'ball'] as const) {
      expect(motion(EVENTS[key]).front).toBeCloseTo(MILESTONES[key], 1)
    }
    const seconds = Object.values(EVENTS)
    expect(seconds).toEqual([...seconds].sort((a, b) => a - b))
  })

  it.each(SIZES)('каждый прибор в кадре, когда до него дошёл свет (%i×%i)', (width, height) => {
    const ratio = width / height
    const motion = createMotion(ratio)
    const side = (sign: number) => PRISM_CORNERS.map(([x, z]): Vec2 => [sign * x, z])
    const edges: [Vec2[], number][] = [
      [[MIRROR.center], EVENTS.mirror],
      [side(1), (EVENTS.prismIn + EVENTS.prismOut) / 2],
      [[[0, LENS.center - LENS.halfWidth], [0, LENS.center + LENS.halfWidth]], EVENTS.lensIn],
      [side(-1), EVENTS.secondOut],
      [[BALL.center], EVENTS.ball],
      [[SCREEN_CENTER], NATURE_OF_LIGHT_SECONDS],
    ]
    for (const [points, time] of edges) {
      for (const point of points) expect(Math.abs(project(point, motion(time), ratio)[0])).toBeLessThan(1)
    }
  })

  it.each(SIZES)('спектр у линзы заметной ширины (%i×%i)', (width, height) => {
    const ratio = width / height
    const frame = createMotion(ratio)(EVENTS.lensIn)
    const [violet, red] = [0.4, 0.7].map((wavelength) => project(tracePath(wavelength).points[4]!, frame, ratio)) as [[number, number], [number, number]]
    const pixels = Math.hypot(((violet[0] - red[0]) * width) / 2, ((violet[1] - red[1]) * height) / 2)
    expect(pixels).toBeGreaterThan(28)
  })
})
