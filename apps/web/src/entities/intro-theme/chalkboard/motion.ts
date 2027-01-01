export const DURATION = 6.5
export const TOUCH = 0.37
export const LAST_STROKE = 5.648
export const LIFT = 5.66
export const CLEAN = 5.85
export const RADIUS = 8.5
const ENTRY = 0.08
const EXIT = 5.8
const TAU = Math.PI * 2
const STEP = 1.8
const SHORTEST_SIDE = 720
const DRAW_SECONDS = 0.14
const STAR_INTERVAL = 0.172
const LOWER_ROW_START = 3.10
const STARS_PER_ROW = 15
// Неровные ряды соответствуют композиции объёмной доски, не сетке.
const TOP = [
  [.11, .175, 13, 4, -.16], [.168, .225, 19, 4, .10], [.225, .137, 19, 5, -.11],
  [.283, .198, 22, 5, .15], [.342, .15, 18, 5, .25], [.389, .228, 14, 5, -.10],
  [.454, .161, 18, 5, -.16], [.513, .224, 16, 5, .13], [.571, .13, 19, 4, -.12],
  [.624, .195, 21, 4, .10], [.686, .163, 20, 5, -.15], [.75, .229, 20, 5, .02],
  [.82, .141, 13, 5, .18], [.89, .196, 18, 5, -.08], [.904, .125, 12, 5, .08],
] as const
const BOTTOM = [
  [.89, .85, 13, 4, .08], [.882, .764, 21, 5, -.17], [.803, .792, 13, 5, .17],
  [.744, .750, 12, 5, -.04], [.683, .831, 22, 4, .15], [.623, .779, 20, 4, .06],
  [.565, .849, 16, 4, -.09], [.50, .786, 12, 5, -.14], [.446, .807, 15, 4, .05],
  [.392, .750, 20, 5, .18], [.34, .827, 18, 5, -.06], [.284, .767, 20, 5, .18],
  [.221, .841, 19, 5, -.18], [.168, .750, 14, 4, .08], [.11, .793, 17, 5, .07],
] as const
export const STAR_COUNT = TOP.length + BOTTOM.length

type Point = { x: number; y: number; time: number; radius: number; start: boolean }
type Position = { x: number; y: number }

export function smooth(from: number, to: number, time: number) {
  const u = Math.min(1, Math.max(0, (time - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function starTimes(index: number) {
  const from = index < STARS_PER_ROW
    ? TOUCH + index * STAR_INTERVAL
    : LOWER_ROW_START + (index - STARS_PER_ROW) * STAR_INTERVAL
  return { from, to: index === STAR_COUNT - 1 ? LAST_STROKE : from + DRAW_SECONDS }
}

export function starProgress(index: number, seconds: number) {
  const { from, to } = starTimes(index)
  return Math.min(1, Math.max(0, (seconds - from) / (to - from)))
}

export function camera(_time: number, aspect: number) {
  const width = Math.max(SHORTEST_SIDE, SHORTEST_SIDE * aspect)
  return { width, height: width / aspect, zoom: 1, cosine: 1, sine: 0, x: 0, y: 0 }
}

// Один контур используется и для видимой линии, и для движения кончика мела.
export function starLayout(aspect = 16 / 9) {
  const { width, height } = camera(0, aspect)
  const portrait = 1 - smooth(.85, 1.22, aspect)
  return [...TOP, ...BOTTOM].map(([cx, cy, size, tips, rotation], id) => {
    const index = id % STARS_PER_ROW
    const lower = id >= STARS_PER_ROW
    const inner = index % 2 === 1
    const column = Math.floor(index / 2)
    const staggered = inner ? .155 + .69 * column / 6 : .1 + .79 * column / 7
    const mobileX = lower ? 1 - staggered : staggered
    const row = inner ? .215 : .148
    const offset = .009 * Math.sin(id * 1.79 + 1.2)
    const mobileY = lower ? 1 - row + offset : row + offset
    const radius = size * (1 + portrait * .16)
    const x = (mix(cx, mobileX, portrait) - .5) * width
    const y = (mix(cy, mobileY, portrait) - .5) * height
    const vertices = Array.from({ length: tips * 2 }, (_, index) => {
      const angle = -Math.PI / 2 + rotation + index * Math.PI / tips
      const variation = 1 + .055 * Math.sin(id * 1.7 + index * 2.4)
      const length = radius * variation * (index % 2 ? tips === 4 ? .35 : .46 : 1)
      return { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length }
    })
    const route: Position[] = [vertices[0]!]
    for (let edge = 0; edge < vertices.length; edge++) {
      const a = vertices[edge]!
      const b = vertices[(edge + 1) % vertices.length]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const length = Math.hypot(dx, dy)
      const count = Math.ceil(length / STEP)
      for (let index = 1; index <= count; index++) {
        const t = index / count
        const grit = Math.sin(t * Math.PI) * (.55 * Math.sin(id * 3.1 + edge * 1.8 + index * .83) + .22 * Math.sin(index * 2.7))
        const pinch = tips === 4 ? .09 * Math.sin(t * Math.PI) : 0
        route.push({ x: mix(mix(a.x, b.x, t), x, pinch) - dy / length * grit, y: mix(mix(a.y, b.y, t), y, pinch) + dx / length * grit })
      }
    }
    const path = route.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ')
    const lineWidth = 2.5 + .32 * Math.sin(id * 1.9) + .018 * (radius - 17)
    return { id, path, route, lineWidth, radius, x, y }
  })
}

export function createDrawing(aspect = 16 / 9) {
  return starLayout(aspect).flatMap(({ id, route, lineWidth }) => {
    const lengths = [0]
    for (let index = 1; index < route.length; index++) {
      const a = route[index - 1]!
      const b = route[index]!
      lengths.push(lengths[index - 1]! + Math.hypot(a.x - b.x, a.y - b.y))
    }
    const total = lengths.at(-1)!
    const { from, to } = starTimes(id)
    return route.map(({ x, y }, index): Point => ({
      x,
      y,
      time: mix(from, to, lengths[index]! / total),
      radius: lineWidth * (.47 + .04 * Math.sin(index * .87 + id)),
      start: index === 0,
    }))
  })
}

export type Drawing = ReturnType<typeof createDrawing>

export function chalkAt(points: Drawing, time: number) {
  let lo = 0
  let hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (points[mid]!.time <= time) lo = mid + 1
    else hi = mid
  }
  const a = points[Math.max(0, lo - 1)]!
  const b = points[Math.min(lo, points.length - 1)]!
  const fraction = a === b ? 0 : (time - a.time) / (b.time - a.time)
  const flight = b.start ? Math.sin(Math.PI * fraction) : 0
  const p = b.start ? smooth(0, 1, fraction) : fraction
  const approach = 1 - smooth(ENTRY, TOUCH, time)
  const depart = smooth(LIFT, EXIT, time)
  const lift = 22 * flight + 92 * approach + 133 * depart
  const heading = 0.48 + 0.19 * Math.sin(time * 4.1) + 0.06 * Math.sin(time * TAU * 1.3) - 0.42 * approach + 0.32 * depart
  const tilt = 0.81 + 0.08 * Math.cos(time * 5.6) + 0.13 * flight - 0.37 * approach - 0.24 * depart
  return {
    x: mix(a.x, b.x, p), y: mix(a.y, b.y, p),
    lift, heading, tilt, count: lo,
    visible: time > ENTRY && time < EXIT,
    offsetX: -0.3 * approach - 0.24 * depart,
    offsetY: 0.16 * approach + 0.18 * depart,
  }
}

export function chooseLitStars(previous: readonly number[], random = Math.random) {
  const available = Array.from({ length: STAR_COUNT }, (_, id) => id).filter((id) => !previous.includes(id))
  const count = Math.min(available.length, 3 + Math.floor(random() * 3))
  const selected: number[] = []
  for (let index = 0; index < count; index++) {
    selected.push(available.splice(Math.floor(random() * available.length), 1)[0]!)
  }
  return selected
}
