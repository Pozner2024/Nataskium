// Полёт букв: со страницы — в воронку из колец, оттуда — в узор вокруг задания
import type { Vector } from '../stage/mesh'
import { onPage, type Side } from './book'
import { cameraAt, tunnelDepth, tunnelHeight, type Camera } from './camera'
import layout from './layout.json'
import { darkness, motion, tallness } from './motion'
import { add, chance, clamp, cross, dot, fromAxes, lerp, mix, multiply, rotate, slerp, smooth, turnAbout, unit, type Quaternion } from './vector'

export type Letter = { char: string; matrix: number[]; gold: number; light: number; place: Vector; isFirstLine: boolean }
type Pose = { place: Vector; turn: Quaternion; size: number }
type Spot = { side: Side; distance: number; y: number; size: number }
// Место в узоре: доли половины кадра, высота буквы — доля его высоты
type Target = { x: number; y: number; size: number; depth: number; twist: Quaternion }
// middle, width и total — в долях кегля
type LineLetter = { kind: 'line'; line: number; order: number; middle: number; width: number; total: number; spot?: Spot }
type SpiralLetter = { kind: 'spiral'; order: number; width: number }
type Actor = { char: string; seed: number; target: Target } & (LineLetter | SpiralLetter)

const PRINTED_LINES = motion.lines.from.length
const PUNCTUATION = '.,?'
const RING = { first: -2.3, gap: 4.1, tilt: 0.2, unwoundAt: 5.2, letter: 0.31, length: 3.7 }
const RADIUS = { wide: [2.05, 1.02], tall: [1.75, 1.6] } as const
const SPIRAL = { first: 1.2, step: 0.125, turn: 0.15, speed: 0.55, letter: 0.17, light: 0.65 }
const HOVER = { distance: 6.4, half: 1.72, seconds: 3.95 }
const SWIRL = 6.5
const RETURN_DEPTH = 2.4
const LANDSCAPE = 16 / 9
const PORTRAIT = 9 / 16
const INWARD: Vector = [0, -1, 0]
const { sin, cos, max, min, hypot, sqrt, exp } = Math

function ease(x: number) {
  const t = clamp(x)
  return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
}

function radii(aspect: number): [number, number] {
  const tall = tallness(aspect)
  return [mix(RADIUS.wide[0], RADIUS.tall[0], tall), mix(RADIUS.wide[1], RADIUS.tall[1], tall)]
}

const actors = castActors()

function lineLetters(): (LineLetter & { char: string; seed: number })[] {
  return layout.lines.flatMap(({ text, edges }, line) => [...text].flatMap((char, order) => {
    if (char === ' ') return []
    const [from, to] = [edges[order]!, edges[order + 1]!]
    const printed = layout.printed.find((it) => it.line === line && it.order === order)
    const spot = printed && { ...printed, side: printed.side as Side }
    return [{ kind: 'line' as const, char, line, order, middle: (from + to) / 2, width: to - from, total: edges.at(-1)!, spot, seed: line * 50 + order }]
  }))
}

function patternTargets(): Target[] {
  return layout.pattern.map(([x, y, size], i) => {
    const isNear = chance(i + 0.31) > 0.93 && size! > 0.02
    const tilt = (k: number, amount: number) => (chance(i + k) - 0.5) * amount
    const twist = multiply(turnAbout([0, 1, 0], tilt(0.2, 0.9)), multiply(turnAbout([1, 0, 0], tilt(0.4, 0.6)), turnAbout([0, 0, 1], tilt(0.6, 0.7))))
    return { x: x!, y: y!, size: size!, depth: isNear ? 4 : 6.8 + 3 * chance(i), twist }
  }).sort((a, b) => b.size - a.size)
}

// Каждой точке узора — ближайшая по направлению буква строки; остальное занимает мелкий виток между кольцами
function castActors(): Actor[] {
  const targets = patternTargets()
  const nowhere = (target: Target) => ({ ...target, size: 0 })
  const free = new Set(lineLetters())
  const cast: Actor[] = []
  const spiral = [...layout.lines.map(({ text }) => text).join(' ')].filter((char) => !PUNCTUATION.includes(char))
  let order = 0
  for (const target of targets) {
    const distance = ({ line, middle, total, seed }: LineLetter & { seed: number }) => {
      const u = middle / total - 0.5
      return hypot(target.x - u * 1.7, target.y - (line % 2 ? -0.7 : 0.7) * (1 - u * u)) + 0.4 * chance(seed)
    }
    const nearest = [...free].reduce<(LineLetter & { char: string; seed: number }) | undefined>((best, it) => (best && distance(best) <= distance(it) ? best : it), undefined)
    const isPunctuation = nearest && PUNCTUATION.includes(nearest.char)
    if (nearest) {
      free.delete(nearest)
      cast.push({ ...nearest, target: isPunctuation ? nowhere(target) : target })
      if (!isPunctuation) continue
    }
    while (spiral[order % spiral.length] === ' ') order++
    cast.push({ kind: 'spiral', char: spiral[order % spiral.length]!, order, width: 0.45, seed: 900 + cast.length, target })
    order++
  }
  for (const letter of free) cast.push({ ...letter, target: nowhere(targets[0]!) })
  return cast
}

export const usedLetters = [...new Set(actors.map(({ char }) => char))]
export const countOf = (char: string) => actors.filter((it) => it.char === char).length

// Виток мелких букв между кольцами: одна непрерывная вращающаяся спираль
function spiralPose({ order }: SpiralLetter, seconds: number, aspect: number): Pose {
  const angle = order * SPIRAL.turn - (seconds - motion.tunnel.from) * SPIRAL.speed
  const [rx, rz] = radii(aspect).map((radius) => radius * (1.24 - 0.004 * order)) as [number, number]
  const along = unit([rx * cos(angle), 0, -rz * sin(angle)])
  return {
    place: [rx * sin(angle), SPIRAL.first + order * SPIRAL.step, tunnelHeight + rz * cos(angle)],
    turn: fromAxes(along, cross(INWARD, along), INWARD),
    size: SPIRAL.letter,
  }
}

// В кольце две строки, верхняя и нижняя, обе читаются слева направо
function ringPose({ line, middle, total }: LineLetter, seconds: number, aspect: number): Pose {
  const tall = tallness(aspect)
  const [rx, rz] = radii(aspect)
  const ring = line >> 1
  const way = line % 2 ? -1 : 1
  const y = RING.first + RING.gap * ring
  const size = min(RING.letter, RING.length / total)
  // Дальние кольца закручены в воронку и распрямляются, подлетая к камере
  const ahead = max(0, y - tunnelDepth(seconds) - RING.unwoundAt)
  let angle = way * (0.05 * sin(seconds * 0.9 + ring * 1.9) + RING.tilt * ahead * smooth(4.15, 5.25, seconds))
  // Шаг по дуге одинаковый, хотя кольцо — эллипс
  const reach = (middle - total / 2) * size
  for (let i = 0; i < 16; i++) angle += reach / 16 / sqrt((rx * cos(angle)) ** 2 + (rz * sin(angle)) ** 2)
  // До входа в тоннель вторая строка держится ниже первой
  const low = line === 1 ? 0.5 * (1 - smooth(0, motion.tunnel.turn, seconds - motion.tunnel.from)) : 0
  const along = unit([rx * cos(angle), 0, -way * rz * sin(angle)])
  const up = cross(INWARD, along)
  const middlePlace: Vector = [rx * sin(angle) - low * mix(1, 0.3, tall), y, tunnelHeight - low * mix(1.3, 0.35, tall) + way * rz * cos(angle)]
  return { place: add(middlePlace, up, -0.3 * size), turn: fromAxes(along, up, INWARD), size }
}

// Первая строка висит дугой перед камерой
function hoverPose({ order, middle, total }: LineLetter, seconds: number, { eye, right, up, forward, tanX }: Camera): Pose {
  const half = min(HOVER.half, tanX * HOVER.distance * 0.86)
  const size = (2 * half) / total
  const u = (middle / total - 0.5) * 2
  const tilt = -u * 0.27
  const along = unit(add(add([0, 0, 0], right, cos(tilt)), up, sin(tilt)))
  const back: Vector = [-forward[0], -forward[1], -forward[2]]
  const height = 0.42 + 0.42 * cos(u * 1.25) - 0.3 * size + 0.015 * sin(seconds * 1.7 + order * 0.6)
  const place = add(add(add(eye, forward, HOVER.distance - 0.35 * (1 - u * u)), right, u * half), up, height)
  return { place, turn: fromAxes(along, unit(cross(back, along)), back), size }
}

function blend(a: Pose, b: Pose, t: number, lift = 0): Pose {
  return { place: add(lerp(a.place, b.place, t), [0, 0, 1], lift * 4 * t * (1 - t)), turn: slerp(a.turn, b.turn, t), size: mix(a.size, b.size, t) }
}

type Look = { pose: Pose; gold: number; light: number }

// Буква отпечатана на странице, отрывается от неё и из чернильной становится золотой
function risingLetter(letter: LineLetter, spot: Spot, seconds: number, aspect: number, hover: Camera): Look | null {
  const { lines, book, tunnel } = motion
  if (spot.side === 'left' && seconds < book.from + 0.4) return null
  const isFirst = letter.line === 0
  const delay = letter.order * (isFirst ? lines.hoverStep : lines.ringStep)
  const rise = ease((seconds - lines.from[letter.line]! - delay) / (isFirst ? lines.hover : lines.ring))
  const goal = () => (isFirst ? hoverPose(letter, seconds, hover) : ringPose(letter, seconds, aspect))
  let pose: Pose
  if (rise === 1) pose = goal()
  else {
    const { place, line, up, normal } = onPage(spot.side, spot.distance, spot.y, min(seconds, book.settled + 0.2))
    const home: Pose = { place: add(place, normal, 0.004), turn: fromAxes(line, up, normal), size: spot.size }
    pose = home
    if (rise > 0) {
      const to = goal()
      pose = {
        place: blend(home, to, rise, isFirst ? 0.32 : 0.12).place,
        turn: slerp(home.turn, to.turn, smooth(0, isFirst ? 0.7 : 0.4, rise)),
        size: mix(home.size, to.size, isFirst ? rise : smooth(0, 0.75, rise)),
      }
    }
  }
  if (isFirst && seconds > tunnel.from) pose = blend(pose, ringPose(letter, seconds, aspect), smooth(0, 1.1, seconds - tunnel.from))
  // Строки, которые поднимаются вместе, в пути приглушены и не спорят друг с другом
  const isDimmed = letter.line > 1 && rise > 0
  const light = isDimmed ? mix(1, 0.25 + 0.75 * smooth(0.55, 1, rise), smooth(0, 0.15, rise)) : 1
  return { pose, gold: smooth(0.02, 0.4, rise), light }
}

function flyingLetter(actor: Actor, seconds: number, aspect: number, hover: Camera): Look | null {
  if (actor.kind === 'line' && actor.line < PRINTED_LINES && actor.spot) return risingLetter(actor, actor.spot, seconds, aspect, hover)
  const light = actor.kind === 'spiral' ? SPIRAL.light * smooth(4.55, 5.55, seconds) : smooth(4.85, 5.65, seconds)
  // Книга в эти секунды и так занимает телефон: место невидимой буквы не считаем
  if (!light) return null
  return { pose: actor.kind === 'spiral' ? spiralPose(actor, seconds, aspect) : ringPose(actor, seconds, aspect), gold: 1, light }
}

// Узор задан для кадра 16:9 или 9:16 и заполняет экран так же, как фон задания (background-size: cover)
function patternPose({ x, y, size, depth, twist }: Target, from: Pose, away: number, end: Camera, aspect: number): Pose {
  const frame = aspect > 1 ? LANDSCAPE : PORTRAIT
  const [coverX, coverY] = [max(1, frame / aspect), max(1, aspect / frame)]
  const offset = add(from.place, end.eye, -1)
  const start: Vector = [dot(offset, end.right), dot(offset, end.up), dot(offset, end.forward)]
  // Буквы, мимо которых камера уже пролетела, возвращаются из-за края кадра
  if (start[2] < RETURN_DEPTH) {
    const out = hypot(start[0], start[1]) || 1
    start[0] *= RETURN_DEPTH / out
    start[1] *= RETURN_DEPTH / out
    start[2] = RETURN_DEPTH
  }
  const [u, v, w] = lerp(start, [x * coverX * end.tanX * depth, y * coverY * end.tanY * depth, depth], away)
  const swirl = (away - 1) * away * SWIRL
  const [c, s] = [cos(swirl), sin(swirl)]
  const face = fromAxes(end.right, end.up, [-end.forward[0], -end.forward[1], -end.forward[2]])
  const height = size * (aspect > 1 ? coverY : 0.6) * 2.5 * end.tanY * depth
  return {
    place: add(add(add(end.eye, end.right, u * c - v * s), end.up, u * s + v * c), end.forward, w),
    turn: slerp(from.turn, multiply(face, twist), away),
    size: mix(from.size, height, away),
  }
}

function toMatrix({ place, turn, size }: Pose, gold: number, width: number): number[] {
  const scale = size * layout.glyph
  // Отпечатанная буква плоская, объём она набирает в полёте
  const thickness = scale * mix(0.02, 1, smooth(0, 0.6, gold))
  const [xx, xy, xz] = rotate(turn, [1, 0, 0])
  const [yx, yy, yz] = rotate(turn, [0, 1, 0])
  const [zx, zy, zz] = rotate(turn, [0, 0, 1])
  const back = (-width / 2) * size
  return [
    xx * scale, xy * scale, xz * scale, 0,
    yx * scale, yy * scale, yz * scale, 0,
    zx * thickness, zy * thickness, zz * thickness, 0,
    place[0] + xx * back, place[1] + xy * back, place[2] + xz * back, 1,
  ]
}

// Камера узора и камера висящей строки от времени не зависят
let fixed = { aspect: 0, end: cameraAt(motion.duration, 1), hover: cameraAt(HOVER.seconds, 1) }
function fixedCameras(aspect: number) {
  if (fixed.aspect !== aspect) fixed = { aspect, end: cameraAt(motion.duration, aspect), hover: cameraAt(HOVER.seconds, aspect) }
  return fixed
}

export function lettersAt(seconds: number, aspect: number): Letter[] {
  const camera = cameraAt(seconds, aspect)
  const { end, hover } = fixedCameras(aspect)
  const { from, spread, length } = motion.scatter
  return actors.flatMap((actor): Letter[] => {
    const away = ease((seconds - from - spread * chance(actor.seed + 0.5)) / length)
    if (away === 1 && !actor.target.size) return []
    const look = flyingLetter(actor, seconds, aspect, hover)
    if (!look) return []
    let { pose, light } = look
    if (away > 0) {
      pose = patternPose(actor.target, pose, away, end, aspect)
      light = actor.target.size ? mix(light, 1, away) : light * (1 - smooth(0, 0.5, away))
    }
    const distance = dot(add(pose.place, camera.eye, -1), camera.forward)
    // Глубина тоннеля тонет в темноте, у самой камеры буква тает
    if (seconds > motion.tunnel.from) light *= mix(1, exp(-max(0, distance - 7) * 0.105), darkness(seconds) * (1 - away)) * smooth(0.35, 1.3, distance)
    if (distance < 0.35 || light < 0.004) return []
    return [{ char: actor.char, gold: look.gold, light, place: pose.place, isFirstLine: actor.kind === 'line' && actor.line === 0, matrix: toMatrix(pose, look.gold, actor.width) }]
  })
}
