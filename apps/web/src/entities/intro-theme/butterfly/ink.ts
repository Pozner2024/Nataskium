// Рисунок бабочки карандашом. Координаты — точки рисунка, ноль в середине тела, x растёт к концу крыла
import { clamp, mix, smooth, TAU } from './math'
import { motion } from './motion'

type Point = [number, number]
type Segment = [number, number, number, number, number, number]
type Curve = { path: Path2D; length: number; point: (fraction: number) => Point }
export type Illustration = { draw: (ctx: CanvasRenderingContext2D, t: number, radius: number) => void; nib: (t: number) => Point }

const { ramp } = motion
const { PI, sin } = Math

const GRAPHITE = '#4b4036'
const CURVE_STEPS = 48
const HATCHES = 165
const HAIRS = 22
const ABDOMEN_RINGS = 7
// Длина недостающего штриха и радиус, до которого доходит волна золота
const GAP = 122
const WAVE_RADIUS = 480
const GLINT_SECONDS = 0.88
const GLINT_RADIUS = 44
const SHOULDER: Point = [17, -55]
const WAIST: Point = [14, 57]

const WING: Segment[] = [
  [59, -110, 148, -162, 220, -174],
  [270, -182, 299, -182, 299, -144],
  [299, -119, 291, -98, 286, -77],
  [280, -40, 269, 3, 226, 8],
  [219, 9, 218, 10, 224, 14],
  [240, 30, 251, 45, 245, 61],
  [244, 66, 253, 75, 243, 92],
  [238, 100, 247, 108, 229, 118],
  [221, 123, 229, 139, 199, 147],
  [190, 150, 189, 168, 165, 168],
  [149, 168, 148, 185, 121, 176],
  [105, 174, 79, 190, 57, 164],
  [29, 132, 18, 98, 14, 57],
]
const VEINS: [Point, Segment][] = [
  [[206, -163], [150, -149, 83, -110, 28, -52]],
  [[261, -149], [190, -147, 135, -125, 45, -62]],
  [[260, -132], [207, -132, 175, -125, 138, -111]],
  [[256, -107], [213, -106, 195, -104, 159, -88]],
  [[251, -84], [199, -99, 121, -90, 26, -46]],
  [[245, -63], [182, -76, 126, -67, 24, -42]],
  [[240, -40], [145, -67, 107, -45, 22, -40]],
  [[233, -15], [134, -45, 75, -36, 23, -36]],
  [[222, 5], [153, -14, 96, -30, 18, -34]],
  [[214, 27], [172, 1, 71, -20, 19, -28]],
  [[218, 52], [148, 10, 84, -4, 18, -23]],
  [[215, 76], [129, 21, 80, 10, 17, -20]],
  [[204, 98], [147, 54, 102, 38, 55, 7]],
  [[183, 118], [128, 68, 72, 43, 17, -14]],
  [[155, 135], [122, 91, 62, 47, 18, -5]],
  [[124, 145], [101, 99, 66, 88, 17, 0]],
  [[99, 150], [75, 90, 54, 101, 15, 5]],
  [[70, 147], [56, 102, 31, 76, 15, 11]],
  [[55, 147], [28, 110, 21, 72, 14, 35]],
]
const BAND: Segment[] = [
  [93, -107, 193, -156, 252, -155],
  [286, -155, 255, -120, 258, -111],
  [255, -97, 260, -92, 252, -82],
  [247, -65, 246, -41, 235, -14],
  [232, -5, 225, 0, 206, 2],
  [215, 24, 226, 40, 218, 61],
  [217, 90, 197, 111, 172, 126],
  [140, 145, 85, 159, 63, 143],
  [39, 120, 21, 81, 16, 22],
]
// Центр, полуоси и наклон пятнышка
const SPOTS: [number, number, number, number, number][] = [
  [191.1, -159.7, 6.4, 2.7, -0.3],
  [213.4, -166.1, 4.7, 2.3, -0.2],
  [233.6, -169.8, 4.4, 2.3, -0.2],
  [250.6, -171.7, 3, 1.9, 0],
  [275.5, -169.9, 5.8, 3.4, 0.6],
  [292.2, -165, 3.4, 1, 0.9],
  [282.4, -151.1, 5.6, 4, 1.1],
  [296.2, -146.3, 3.7, 1.2, 1.4],
  [283.1, -131.2, 5.2, 3.5, 1.5],
  [295, -127.7, 2.9, 1, -1.5],
  [291.7, -111.8, 3.5, 1.3, -1.6],
  [276.9, -103.8, 6.5, 4, -1.5],
  [287, -92, 4.1, 1.3, -1.3],
  [270.2, -74.7, 6.4, 3.8, -1.5],
  [282.6, -72.3, 3.8, 1.1, -1.5],
  [249.9, -46.5, 2.8, 2.4, -1.4],
  [261.2, -43.3, 5.9, 3.3, -1.2],
  [271, -35.2, 4.7, 1.2, -1.2],
  [251.7, -21.7, 5.6, 3.1, -1.1],
  [261.7, -15.7, 4.4, 1.1, -1],
  [204.4, 13.4, 2.6, 1.9, 1],
  [216.1, 18.5, 4.4, 2.3, 0.9],
  [226.1, 32.6, 4.8, 2.5, 1],
  [240.4, 37.2, 3.5, 0.9, 1],
  [231.8, 51.3, 5.7, 3.1, 1.4],
  [220.7, 48, 2.6, 1.9, 1.4],
  [243.2, 60.6, 6.9, 1.2, -1.6],
  [230.6, 76.2, 6.2, 3.3, -1.4],
  [240.3, 89.9, 6.1, 1.5, -1.2],
  [217.1, 87.2, 2.8, 2.1, -1.4],
  [222.9, 102.3, 5.8, 3.3, -1.1],
  [229.4, 115.8, 4.1, 1.2, -0.7],
  [224.8, 121.4, 3.6, 1.3, -1.1],
  [210.3, 120, 4.8, 3.4, -1.3],
  [199.2, 112.5, 2.3, 2.1, -1.2],
  [192.4, 132.6, 5.8, 3.6, -0.5],
  [200.4, 143.5, 4.4, 1.3, -0.3],
  [192.7, 149, 4.8, 1.3, -0.9],
  [176.7, 142, 4.3, 3.8, -1.4],
  [159.6, 149.9, 5.7, 3.7, -0.2],
  [163.9, 162.9, 4.6, 1.1, 0],
  [154.8, 165.8, 5.4, 1.2, -0.6],
  [140.5, 157.1, 4.3, 3.5, -0.6],
  [121.3, 161.6, 6, 3.6, 0],
  [119.8, 174.2, 3.5, 1.1, 0.1],
  [110.9, 174.5, 5.2, 1.1, -0.3],
  [98.1, 162.2, 4.8, 3.4, 0],
  [79.4, 159.9, 4.6, 2.9, 0.5],
  [77.6, 171.2, 3.4, 0.9, 0.5],
  [65.8, 155.4, 3.7, 2.8, 0.5],
]

// По таблице длин остриё карандаша держится точно на конце штриха
function curve(start: Point, segments: Segment[]): Curve {
  const path = new Path2D()
  const samples: [number, number, number][] = [[...start, 0]]
  let length = 0
  path.moveTo(...start)
  for (const segment of segments) {
    const [x0, y0] = samples[samples.length - 1]!
    const [x1, y1, x2, y2, x3, y3] = segment
    path.bezierCurveTo(...segment)
    for (let i = 1; i <= CURVE_STEPS; i++) {
      const u = i / CURVE_STEPS
      const v = 1 - u
      const x = v ** 3 * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * x3
      const y = v ** 3 * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * y3
      const [prevX, prevY] = samples[samples.length - 1]!
      length += Math.hypot(x - prevX, y - prevY)
      samples.push([x, y, length])
    }
  }

  function point(fraction: number): Point {
    const distance = length * clamp(fraction)
    let lo = 0
    let hi = samples.length - 1
    while (hi - lo > 1) {
      const middle = (lo + hi) >> 1
      if (samples[middle]![2] < distance) lo = middle
      else hi = middle
    }
    const a = samples[lo]!
    const b = samples[hi]!
    const u = (distance - a[2]) / (b[2] - a[2])
    return [mix(a[0], b[0], u), mix(a[1], b[1], u)]
  }

  return { path, length, point }
}

function reverse(start: Point, segments: Segment[]): Segment[] {
  return segments.map(([x, y, a, b], i): Segment => {
    const previous = segments[i - 1]
    return [a, b, x, y, ...(previous ? [previous[4], previous[5]] as Point : start)]
  }).reverse()
}

function ellipse(x: number, y: number, a: number, b: number, angle: number): Path2D {
  const path = new Path2D()
  path.ellipse(x, y, a, b, angle, 0, TAU)
  return path
}

// Не пересекающиеся штрихи одного вида собраны в один путь: на телефоне важнее число штрихов, чем их длина
function join(paths: Path2D[]): Path2D {
  const joined = new Path2D()
  paths.forEach((path) => joined.addPath(path))
  return joined
}

function createHatch(wing: Curve, random: () => number): Path2D[] {
  return Array.from({ length: HATCHES }, (_, i) => {
    const [x, y] = wing.point(0.16 + (0.64 * i) / HATCHES)
    const v = 0.015 + 0.027 * random()
    const path = new Path2D()
    path.moveTo(x, y)
    path.lineTo(x * (1 - v), y - (y + 32) * v)
    return path
  })
}

function createHairs(): Path2D[] {
  return Array.from({ length: HAIRS }, (_, i) => {
    const y = -51 + i * 4.4
    const x = 13 + 5 * Math.exp(-((y + 35) ** 2) / 430)
    const hair = new Path2D()
    hair.moveTo(x, y)
    hair.quadraticCurveTo(x - 3, y + 1, x * (0.32 + 0.25 * sin(i)), y + 6)
    return hair
  })
}

function createRings(): Path2D[] {
  return Array.from({ length: ABDOMEN_RINGS }, (_, i) => {
    const y = 49 + 10 * i
    const width = 13 - 5 * (i / (ABDOMEN_RINGS - 1)) ** 2
    const path = new Path2D()
    path.moveTo(-width, y)
    path.quadraticCurveTo(0, y + 6, width, y)
    return path
  })
}

// Золото расходится от начала штриха
function graphite(ctx: CanvasRenderingContext2D, t: number): string | CanvasGradient {
  if (t <= motion.closure) return GRAPHITE
  const wave = 390 * ramp(t, motion.closure, motion.unfold + 0.08)
  const ink = ctx.createRadialGradient(-17, -55, 0, -17, -55, WAVE_RADIUS)
  const at = (offset: number) => clamp((wave + offset) / WAVE_RADIUS)
  ink.addColorStop(0, '#ab6914')
  ink.addColorStop(at(-58), '#bb771a')
  ink.addColorStop(at(-10), '#efae31')
  ink.addColorStop(at(0), '#ffd970')
  ink.addColorStop(at(34), GRAPHITE)
  return ink
}

function drawGlint(ctx: CanvasRenderingContext2D, t: number) {
  const seconds = t - motion.closure
  if (seconds <= 0 || seconds >= GLINT_SECONDS) return
  const light = ramp(seconds, 0, 0.14) * (1 - ramp(seconds, 0.15, GLINT_SECONDS))
  ctx.save()
  ctx.translate(-SHOULDER[0], SHOULDER[1])
  const ring = ctx.createRadialGradient(0, 0, 0, 0, 0, GLINT_RADIUS)
  ring.addColorStop(0, '#ffffe8')
  ring.addColorStop(0.14, '#ffe596')
  ring.addColorStop(0.45, '#ffc75269')
  ring.addColorStop(1, '#ffb32a00')
  ctx.globalAlpha = light
  ctx.fillStyle = ring
  ctx.fillRect(-GLINT_RADIUS, -GLINT_RADIUS, 2 * GLINT_RADIUS, 2 * GLINT_RADIUS)
  ctx.rotate(0.18 * seconds)
  ctx.fillStyle = '#fffee2'
  for (let i = 0; i < 4; i++) {
    ctx.rotate(PI / 2)
    const ray = new Path2D()
    ray.moveTo(-2, 0)
    ray.lineTo(0, (i % 2 ? 24 : 13) * light)
    ray.lineTo(2, 0)
    ctx.fill(ray)
  }
  ctx.restore()
}

// Краска идёт от груди вдоль жилок и стирает карандаш под собой, контур остаётся впереди неё
function washAway(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.save()
  ctx.translate(0, -24)
  ctx.scale(1, 1 / 0.53)
  const wash = ctx.createRadialGradient(0, 0, Math.max(0, radius - 32), 0, 0, radius + 6)
  wash.addColorStop(0, '#000')
  wash.addColorStop(1, '#0000')
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = wash
  ctx.fillRect(-330, -245, 660, 490)
  ctx.restore()
}

export function createIllustration(random: () => number): Illustration {
  const wing = curve(SHOULDER, WING)
  const returning = curve(WAIST, reverse(SHOULDER, WING))
  const abdomen = curve([-14, 57], [[-12, 96, -10, 127, 0, 135], [11, 127, 12, 96, 14, 57]])
  const head = curve(SHOULDER, [[14, -62, 21, -71, 16, -80], [9, -96, -10, -96, -16, -80], [-21, -71, -14, -62, -17, -55]])
  const thorax = curve(SHOULDER, [[25, -32, 23, -22, 16, -6], [11, 9, 15, 37, 14, 57]])
  const antenna = curve([9, -87], [[18, -118, 51, -146, 82, -176]])
  const antennaTip = curve([75, -169], [[78, -173, 84, -178, 86, -178]])
  const border = curve([30, -53], BAND)
  const veins = VEINS.map(([start, segment]) => curve(start, [segment]).path)
  const spotsOf = (isLarge: boolean) => join(SPOTS.filter(([, , a]) => a > 4 === isLarge).map((spot) => ellipse(...spot)))
  const largeSpots = spotsOf(true)
  const smallSpots = spotsOf(false)
  const hatch = join(createHatch(wing, random))
  const eye = ellipse(11, -78, 4.2, 5.6, 0.24)
  const hairs = join(createHairs())
  const rings = join(createRings())

  // Недостающая дуга и остриё карандаша идут по одной кривой
  function drawnShare(t: number): number {
    const u = clamp((t - motion.contact) / (motion.closure - motion.contact))
    const finished = 0.45 * smooth(u) + 0.55 * ramp(u, 0, 1)
    return 1 - (GAP * (1 - finished)) / returning.length
  }

  function nib(t: number): Point {
    const [x, y] = returning.point(drawnShare(t))
    return [-x, y]
  }

  function draw(ctx: CanvasRenderingContext2D, t: number, radius: number) {
    ctx.strokeStyle = graphite(ctx, t)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const stroke = (path: Path2D, width: number, strength = 1) => {
      ctx.globalAlpha = strength
      ctx.lineWidth = width
      ctx.stroke(path)
    }
    stroke(head.path, 1.42)
    stroke(abdomen.path, 1.4)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      if (side < 0 && t < motion.closure) ctx.setLineDash([returning.length * drawnShare(t), returning.length + 10])
      stroke(returning.path, 1.57)
      ctx.setLineDash([])
      stroke(border.path, 0.93, 0.8)
      for (const path of veins) stroke(path, 0.98, 0.85)
      stroke(hatch, 0.61, 0.45)
      stroke(largeSpots, 0.98, 0.86)
      stroke(smallSpots, 0.74, 0.86)
      stroke(thorax.path, 1.29, 0.94)
      stroke(antenna.path, 1.16)
      stroke(antennaTip.path, 3.2)
      stroke(eye, 0.87, 0.82)
      stroke(hairs, 0.77, 0.53)
      ctx.restore()
    }
    stroke(rings, 0.96, 0.81)
    ctx.globalAlpha = 1
    drawGlint(ctx, t)
    if (radius > 0) washAway(ctx, radius)
  }

  return { draw, nib }
}
