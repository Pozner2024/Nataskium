// Оптическая схема интро в горизонтальной плоскости лучей: x вправо, z к зрителю, единица — около половины ребра призмы.
// Зеркало → призма → линза → такая же призма, отражённая относительно плоскости линзы (x = 0) → шариковая линза → экран.
// Схема симметрична, а фокус линзы подобран так, что внутри неё лучи всех цветов идут вдоль оси.
// Поэтому вторая половина пути — зеркальное обращение первой, и цвета снова складываются в один белый луч
export type Vec2 = readonly [number, number]
type Segment = { from: Vec2; to: Vec2 }

const DEGREE = Math.PI / 180

// Границы видимого спектра, мкм
export const VIOLET = 0.4
export const RED = 0.7

// Формула Коши n = A + B / λ²: плотный флинт SF10 (сильная дисперсия, без преувеличения) и лёгкий крон BK7
export function flintIndex(wavelength: number): number {
  return 1.728 + 0.01342 / wavelength ** 2
}

export function crownIndex(wavelength: number): number {
  return 1.5046 + 0.0042 / wavelength ** 2
}

const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1]
const along = (point: Vec2, direction: Vec2, distance: number): Vec2 => [point[0] + direction[0] * distance, point[1] + direction[1] * distance]
const unit = (angle: number): Vec2 => [Math.cos(angle), Math.sin(angle)]
const mirrored = ([x, z]: Vec2): Vec2 => [-x, z]

function normalize([x, z]: Vec2): Vec2 {
  const length = Math.hypot(x, z)
  return [x / length, z / length]
}

export function reflect(direction: Vec2, normal: Vec2): Vec2 {
  return along(direction, normal, -2 * dot(direction, normal))
}

// Закон Снеллиуса в векторном виде; null — полное внутреннее отражение
export function refract(direction: Vec2, normal: Vec2, from: number, to: number): Vec2 | null {
  const facing: Vec2 = dot(direction, normal) > 0 ? [-normal[0], -normal[1]] : normal
  const ratio = from / to
  const cosine = -dot(direction, facing)
  const rest = 1 - ratio * ratio * (1 - cosine * cosine)
  if (rest < 0) return null
  const [x, z] = facing
  const shift = ratio * cosine - Math.sqrt(rest)
  return [ratio * direction[0] + shift * x, ratio * direction[1] + shift * z]
}

// Равносторонняя призма. Углы отсчитаны так, чтобы середина веера выходила вдоль оси x
const INCIDENCE = 56 * DEGREE
const APEX = 60 * DEGREE
const PRISM_SIDE = 1.9
const PRISM_DISTANCE = 4.8
// Где луч входит в грань: доля ребра от вершины
const ENTRY_FROM_APEX = 0.5

function exitDirection(wavelength: number, direction: Vec2, entryNormal: Vec2, exitNormal: Vec2): Vec2 {
  const n = flintIndex(wavelength)
  const inside = refract(direction, entryNormal, 1, n)
  const outside = inside && refract(inside, exitNormal, n, 1)
  if (!outside) throw new Error('Полное внутреннее отражение в призме')
  return outside
}

function buildPrism() {
  const angle = (v: Vec2) => Math.atan2(v[1], v[0])
  // Сначала грань выхода смотрит вдоль x, затем всё поворачивается на угол середины веера
  const entry = 2 * APEX
  const incoming = entry + Math.PI + INCIDENCE
  const edges = [VIOLET, RED].map((wavelength) => angle(exitDirection(wavelength, unit(incoming), unit(entry), unit(0))))
  const turn = -(edges[0]! + edges[1]!) / 2
  const entryNormal = unit(entry + turn)
  const exitNormal = unit(turn)
  const direction = unit(incoming + turn)

  // Вершины от точки входа: грани расходятся от вершины преломляющего угла вдоль своих касательных
  const entryTangent = unit(entry + turn + Math.PI / 2)
  const exitTangent = unit(turn - Math.PI / 2)
  const apexFromEntry = along([0, 0], entryTangent, -ENTRY_FROM_APEX * PRISM_SIDE)
  const middle = (VIOLET + RED) / 2
  const inside = refract(direction, entryNormal, 1, flintIndex(middle))!
  const toExit = dot(apexFromEntry, exitNormal) / dot(inside, exitNormal)
  const exit = along([0, 0], inside, toExit)
  const entryPoint: Vec2 = [-PRISM_DISTANCE - exit[0], -exit[1]]
  const apex = along(entryPoint, entryTangent, -ENTRY_FROM_APEX * PRISM_SIDE)
  return {
    entryPoint,
    direction,
    apex,
    entryCorner: along(apex, entryTangent, PRISM_SIDE),
    exitCorner: along(apex, exitTangent, PRISM_SIDE),
  }
}

export const PRISM = buildPrism()
export const PRISM_CORNERS: readonly [Vec2, Vec2, Vec2] = [PRISM.apex, PRISM.entryCorner, PRISM.exitCorner]

// Двояковыпуклая цилиндрическая линза в плоскости симметрии. Радиус и сдвиг центра подобраны расчётом:
// расхождение цветов на выходе из второй призмы наименьшее (не больше 0,1°)
export const LENS = { radius: 2.474, center: -0.004, thickness: 0.5, halfWidth: 0.8 }

const MIRROR_DISTANCE = 3.7
const SOURCE_DISTANCE = 9
export const SOURCE_DIRECTION: Vec2 = unit(4 * DEGREE)
export const MIRROR = {
  center: along(PRISM.entryPoint, PRISM.direction, -MIRROR_DISTANCE),
  normal: normalize([PRISM.direction[0] - SOURCE_DIRECTION[0], PRISM.direction[1] - SOURCE_DIRECTION[1]]),
}
export const SOURCE = along(MIRROR.center, SOURCE_DIRECTION, -SOURCE_DISTANCE)

function crossSegment(point: Vec2, direction: Vec2, { from, to }: Segment): Vec2 {
  const edge: Vec2 = [to[0] - from[0], to[1] - from[1]]
  const cross = direction[0] * edge[1] - direction[1] * edge[0]
  const offset: Vec2 = [from[0] - point[0], from[1] - point[1]]
  const distance = (offset[0] * edge[1] - offset[1] * edge[0]) / cross
  const share = (offset[0] * direction[1] - offset[1] * direction[0]) / cross
  if (distance <= 0 || share < 0 || share > 1) throw new Error('Луч прошёл мимо грани')
  return along(point, direction, distance)
}

function segmentNormal({ from, to }: Segment): Vec2 {
  return normalize([to[1] - from[1], from[0] - to[0]])
}

type Ray = { point: Vec2; direction: Vec2 }

function through(ray: Ray, face: Segment, before: number, after: number): Ray {
  const point = crossSegment(ray.point, ray.direction, face)
  const direction = refract(ray.direction, segmentNormal(face), before, after)
  if (!direction) throw new Error('Полное внутреннее отражение в призме')
  return { point, direction }
}

// side: −1 — ближняя к призме поверхность (центр кривизны справа), 1 — дальняя
function throughLens(ray: Ray, side: -1 | 1, before: number, after: number): Ray {
  const center: Vec2 = [-side * (LENS.radius - LENS.thickness / 2), LENS.center]
  const offset: Vec2 = [ray.point[0] - center[0], ray.point[1] - center[1]]
  const b = dot(offset, ray.direction)
  const point = along(ray.point, ray.direction, -b + side * Math.sqrt(b * b - dot(offset, offset) + LENS.radius ** 2))
  if (Math.abs(point[1] - LENS.center) > LENS.halfWidth) throw new Error('Луч прошёл мимо линзы')
  const direction = refract(ray.direction, normalize([point[0] - center[0], point[1] - center[1]]), before, after)!
  return { point, direction }
}

export type RayPath = {
  // Точки по порядку: источник, зеркало, вход и выход первой призмы, линзы, второй призмы
  points: Vec2[]
  // Направление после каждой точки
  directions: Vec2[]
}

// Полный путь одного цвета: каждая граница сред считается по закону Снеллиуса
export function tracePath(wavelength: number): RayPath {
  const flint = flintIndex(wavelength)
  const crown = crownIndex(wavelength)
  const [apex, entryCorner, exitCorner] = PRISM_CORNERS
  const entryFace = { from: apex, to: entryCorner }
  const exitFace = { from: apex, to: exitCorner }
  const reversed = ({ from, to }: Segment): Segment => ({ from: mirrored(from), to: mirrored(to) })

  const rays: Ray[] = [{ point: SOURCE, direction: SOURCE_DIRECTION }]
  const add = (next: (ray: Ray) => Ray) => rays.push(next(rays[rays.length - 1]!))
  add((ray) => ({
    point: along(ray.point, ray.direction, SOURCE_DISTANCE),
    direction: reflect(ray.direction, MIRROR.normal),
  }))
  add((ray) => through(ray, entryFace, 1, flint))
  add((ray) => through(ray, exitFace, flint, 1))
  add((ray) => throughLens(ray, -1, 1, crown))
  add((ray) => throughLens(ray, 1, crown, 1))
  add((ray) => through(ray, reversed(exitFace), 1, flint))
  add((ray) => through(ray, reversed(entryFace), flint, 1))
  return { points: rays.map(({ point }) => point), directions: rays.map(({ direction }) => direction) }
}

// Белый луч после второй призмы
export const OUTPUT = { point: mirrored(PRISM.entryPoint), direction: [PRISM.direction[0], -PRISM.direction[1]] as Vec2 }

// Шариковая линза: собирает тонкий луч совсем рядом с собой, дальше он расходится широким конусом
export const BEAM_RADIUS = 0.045
const BALL_RADIUS = 0.14
const BALL_DISTANCE = 2.1
const SCREEN_DISTANCE = 5

function buildBall() {
  const n = flintIndex((VIOLET + RED) / 2)
  const incidence = Math.asin(BEAM_RADIUS / BALL_RADIUS)
  const inside = Math.asin(BEAM_RADIUS / BALL_RADIUS / n)
  // Крайний луч преломляется дважды, на входе и на выходе, и каждый раз поворачивает к оси
  const spread = 2 * (incidence - inside)
  return {
    center: along(OUTPUT.point, OUTPUT.direction, BALL_DISTANCE),
    radius: BALL_RADIUS,
    spread,
    focus: BEAM_RADIUS / Math.sin(spread),
  }
}

export const BALL = buildBall()
export const SCREEN_CENTER = along(BALL.center, OUTPUT.direction, SCREEN_DISTANCE)

// Длина пути по порядку этапов: по ней движется фронт света
export const MILESTONES = (() => {
  const { points } = tracePath((VIOLET + RED) / 2)
  const stops = [...points, BALL.center, SCREEN_CENTER]
  let total = 0
  const lengths = stops.map((point, index) => {
    const previous = stops[index - 1]
    if (previous) total += Math.hypot(point[0] - previous[0], point[1] - previous[1])
    return total
  })
  const [source, mirror, prismIn, prismOut, lensIn, lensOut, secondIn, secondOut, ball, screen] = lengths as [
    number, number, number, number, number, number, number, number, number, number,
  ]
  return { source, mirror, prismIn, prismOut, lensIn, lensOut, secondIn, secondOut, ball, screen }
})()
