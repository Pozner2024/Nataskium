// Раскладывает песчинки по поверхностям и заранее считает всё, что не меняется в кадре: видимость, тени, порядок полёта
import { hourglassSand, streamSample } from './hourglass'
import { castle, locomotive, pyramid, temple, wave } from './monuments'
import { placed, SAMPLE_SIZE, type Surface } from './surfaces'
import { ERAS, sweepOf, type Era } from './timing'

// Запись песчинки в буфере: место и очередь (int16 × 4), нормаль и рассеянный свет (int8 × 4), тень, оттенок, вид (uint8 × 4)
export const STRIDE = 16
export const RANGE = 8
export const KIND = { solid: 0, stream: 1, dust: 2 } as const

export type Grains = {
  data: ArrayBuffer
  // Радиус песчинки, при котором поверхность выглядит сплошной
  size: number
  halfWidth: number
  halfDepth: number
  height: number
}
export type Baked = { grains: Record<Era, Grains>; seeds: Uint8Array; count: number }
export type Layout = { count: number; aspect: number }
// area — поверхность на одну песчинку
type Cloud = { points: Float32Array; shadow: Float32Array; ambient: Float32Array; kinds: Uint8Array; area: number }
type Direction = readonly [number, number, number]
type Look = { yaw: number; cull: boolean; surfaces: Surface[]; stream?: number; coarse?: number }

// Свет слева сверху и спереди; тот же вектор в шейдерах
export const LIGHT: Direction = [-0.56, 0.68, 0.47]
const SOFT_LIGHTS: Direction[] = [LIGHT, [-0.61, 0.65, 0.45]]
const SKY: Direction[] = [[0, 1, 0], [0.7, 0.6, 0.38], [-0.7, 0.6, 0.38], [0.1, 0.35, 0.93], [0.88, 0.15, 0.45], [-0.88, 0.15, 0.45]]
// Камера за время интро обходит сооружение в этих пределах (camera.ts)
export const ORBIT = 0.36
const CAMERA_PITCH = 0.1
const VIEWS: Direction[] = [0, ORBIT / 2, ORBIT].map((yaw) => [Math.sin(yaw) * Math.cos(CAMERA_PITCH), Math.sin(CAMERA_PITCH), Math.cos(yaw) * Math.cos(CAMERA_PITCH)])

// Чем больше песчинок, тем подробнее карта теней
const GRID = { least: 224, most: 512, perGrain: 0.9 }
const PROBES_PER_CELL = 2.6
// Прямому свету нужен мягкий край, рассеянному и видимости хватает соседних клеток
const SOFT_TAPS = 9
const QUICK_TAPS = 5
const DUST_SHARE = 0.004
const SLABS = 26
const PORTRAIT_ASPECT = 0.85
const SEED = 20261227
// Последовательность Робертса на плоскости: точки ложатся почти на равных расстояниях
const STEP_U = 0.7548776662
const STEP_V = 0.569840291
const JITTER = 0.012

function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Карта глубины с одной стороны: самая близкая песчинка в каждой клетке закрывает остальные.
// Самое горячее место расчёта: миллионы обращений, поэтому без массивов и вложенных функций внутри циклов
function createDepthGrid(points: Float32Array, count: number, [dx, dy, dz]: Direction, reach: number, grid: number, taps = SOFT_TAPS) {
  const flat = Math.hypot(dx, dz) || 1
  const isTop = Math.abs(dy) > 0.99
  const rx = isTop ? 1 : dz / flat
  const rz = isTop ? 0 : -dx / flat
  const ux = dy * rz
  const uy = dz * rx - dx * rz
  const uz = -dy * rx
  const neighbours = Int32Array.from([0, 1, -1, grid, -grid, 2, -2, 2 * grid, -2 * grid].slice(0, taps))
  const depth = new Float32Array(grid * grid).fill(-1e9)
  const scale = grid / (reach * 2)
  const last = grid - 1
  const shiftV = reach - (reach / 2) * uy
  for (let i = 0, p = 0; i < count; i++, p += SAMPLE_SIZE) {
    const x = points[p]!
    const y = points[p + 1]!
    const z = points[p + 2]!
    const u = Math.min(last, Math.max(0, (x * rx + z * rz + reach) * scale)) | 0
    const v = Math.min(last, Math.max(0, (x * ux + y * uy + z * uz + shiftV) * scale)) | 0
    const at = v * grid + u
    const d = x * dx + y * dy + z * dz
    if (d > depth[at]!) depth[at] = d
  }
  // Доля открытых клеток вокруг точки: край тени мягкий и без ряби
  return (x: number, y: number, z: number, bias: number) => {
    const u = Math.min(last, Math.max(0, (x * rx + z * rz + reach) * scale)) | 0
    const v = Math.min(last, Math.max(0, (x * ux + y * uy + z * uz + shiftV) * scale)) | 0
    const at = v * grid + u
    const limit = x * dx + y * dy + z * dz + bias
    let open = 0
    for (let k = 0; k < taps; k++) if (!(depth[at + neighbours[k]!]! > limit)) open++
    return open / taps
  }
}

// Возвращает площадь на одну песчинку там, где поверхность повёрнута к зрителю.
// even — точки из последовательности с равномерным шагом: меньше просветов, чем у случайных.
// На одной большой поверхности (волна) такой шаг виден решёткой, там точки случайные
function scatter(surfaces: Surface[], count: number, random: () => number, out: Float32Array, even: boolean, accept?: (at: number) => boolean): number {
  const edges = new Float64Array(surfaces.length)
  let area = 0
  surfaces.forEach((surface, i) => (edges[i] = area += surface.area))
  const one = new Float32Array(SAMPLE_SIZE)
  let kept = 0
  let tried = 0
  const limit = count * 16
  const starts = surfaces.map(() => random())
  const taken = new Uint32Array(surfaces.length)
  while (kept < count && tried < limit) {
    tried++
    const target = random() * area
    let low = 0
    let high = edges.length - 1
    while (low < high) {
      const middle = (low + high) >> 1
      if (edges[middle]! < target) low = middle + 1
      else high = middle
    }
    if (even) {
      const step = ++taken[low]!
      surfaces[low]!.sample((starts[low]! + step * STEP_U + random() * JITTER) % 1, (starts[low]! + step * STEP_V + random() * JITTER) % 1, one)
    } else surfaces[low]!.sample(random(), random(), one)
    out.set(one, kept * SAMPLE_SIZE)
    if (one[6]! > 0 && (!accept || accept(kept))) kept++
  }
  // Поверхность кончилась раньше песчинок (не должно случаться): остаток повторяет уже найденные места
  for (let i = kept; i < count && kept > 0; i++) out.copyWithin(i * SAMPLE_SIZE, (i % kept) * SAMPLE_SIZE, (i % kept + 1) * SAMPLE_SIZE)
  return area / Math.max(1, tried)
}

// Середина фигуры вместе с пристройками — на оси кадра
function centre(points: Float32Array, count: number): readonly [number, number] {
  const [low, high] = [[Infinity, Infinity], [-Infinity, -Infinity]]
  for (let i = 0; i < count; i++) {
    for (const k of [0, 1]) {
      const value = points[i * SAMPLE_SIZE + k * 2]!
      low[k] = Math.min(low[k]!, value)
      high[k] = Math.max(high[k]!, value)
    }
  }
  const shift = [(low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2] as const
  for (let i = 0; i < count; i++) {
    points[i * SAMPLE_SIZE]! -= shift[0]
    points[i * SAMPLE_SIZE + 2]! -= shift[1]
  }
  return shift
}

function bakeCloud({ yaw, cull, surfaces: source, stream = 0 }: Look, count: number, random: () => number): Cloud {
  let surfaces = yaw ? placed(source, { yaw }) : source
  const grid = Math.round(Math.min(GRID.most, Math.max(GRID.least, Math.sqrt(count) * GRID.perGrain)))
  const probes = Math.round(grid * grid * PROBES_PER_CELL)
  const probe = new Float32Array(probes * SAMPLE_SIZE)
  scatter(surfaces, probes, random, probe, cull)
  if (cull) {
    const [x, z] = centre(probe, probes)
    surfaces = placed(surfaces, { x: -x, z: -z })
  }
  let reach = 1
  for (let i = 0; i < probes; i++) reach = Math.max(reach, Math.hypot(probe[i * SAMPLE_SIZE]!, probe[i * SAMPLE_SIZE + 2]!), probe[i * SAMPLE_SIZE + 1]! * 0.75)
  reach *= 1.05
  const cellSize = (reach * 2) / grid
  const points = new Float32Array(count * SAMPLE_SIZE)
  const views = cull ? VIEWS.map((direction) => ({ direction, open: createDepthGrid(probe, probes, direction, reach, grid, QUICK_TAPS) })) : []
  const accept = cull
    ? (at: number) => {
        const p = at * SAMPLE_SIZE
        // Плоскости, видимые вскользь, занимают мало места в кадре: песчинок на них нужно меньше
        const middle = VIEWS[1]!
        const facing = points[p + 3]! * middle[0] + points[p + 4]! * middle[1] + points[p + 5]! * middle[2]
        if (random() > 0.2 + facing * 1.1) return false
        return views.some(({ direction, open }) => (
          points[p + 3]! * direction[0] + points[p + 4]! * direction[1] + points[p + 5]! * direction[2] > -0.05
          && open(points[p]!, points[p + 1]!, points[p + 2]!, cellSize * 3.2) > 0.3
        ))
      }
    : undefined
  const streamCount = Math.round(count * stream)
  const area = scatter(surfaces, count - streamCount, random, points, cull, accept)

  const lights = SOFT_LIGHTS.map((direction) => createDepthGrid(probe, probes, direction, reach, grid))
  const sky = SKY.map((direction) => createDepthGrid(probe, probes, direction, reach, grid, QUICK_TAPS))
  const shadow = new Float32Array(count)
  const ambient = new Float32Array(count)
  const kinds = new Uint8Array(count)
  const lift = cellSize * 1.4
  for (let i = 0; i < count - streamCount; i++) {
    const p = i * SAMPLE_SIZE
    // Точка чуть отходит от поверхности, иначе она затеняет сама себя
    const x = points[p]! + points[p + 3]! * lift
    const y = points[p + 1]! + points[p + 4]! * lift
    const z = points[p + 2]! + points[p + 5]! * lift
    for (const open of lights) shadow[i]! += open(x, y, z, cellSize * 1.8) / lights.length
    for (const open of sky) ambient[i]! += open(x, y, z, cellSize * 2.4) / sky.length
  }
  const one = new Float32Array(SAMPLE_SIZE)
  for (let i = count - streamCount; i < count; i++) {
    streamSample(random(), random(), one)
    points.set(one, i * SAMPLE_SIZE)
    shadow[i] = ambient[i] = 1
    kinds[i] = KIND.stream
  }
  return { points, shadow, ambient, kinds, area }
}

// Песчинки по горизонтальным слоям, внутри слоя — слева направо: соседние летят рядом, поток не путается
function layered({ points }: Cloud, count: number, direction: 1 | -1, order?: Uint32Array): Uint32Array {
  let top = 0.01
  for (let i = 0; i < count; i++) top = Math.max(top, points[i * SAMPLE_SIZE + 1]!)
  const keys = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    const p = (order ? order[i]! : i) * SAMPLE_SIZE
    const height = points[p + 1]! / top
    const slab = Math.floor((direction > 0 ? height : 1 - height) * (SLABS - 0.001))
    const across = Math.floor(((points[p]! + RANGE) / (RANGE * 2)) * 4095)
    keys[i] = (slab * 4096 + Math.min(4095, Math.max(0, across))) * 2 ** 20 + i
  }
  keys.sort()
  return Uint32Array.from(keys, (key) => key % 2 ** 20)
}

const STRIPES = 260
// Песчаный фронт идёт поперёк кадра: песчинки полосами по ширине, в полосе — по высоте. Соседи остаются соседями
function swept({ points }: Cloud, count: number, direction: number, order?: Uint32Array): Uint32Array {
  const angle = ORBIT / 2
  const keys = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    const p = (order ? order[i]! : i) * SAMPLE_SIZE
    const across = (points[p]! * Math.cos(angle) - points[p + 2]! * Math.sin(angle)) * direction
    keys[i] = Math.round(((across + 12) / 24) * 1048575) * 2 ** 20 + i
  }
  keys.sort()
  const size = Math.ceil(count / STRIPES)
  for (let start = 0; start < count; start += size) {
    const stripe = keys.subarray(start, Math.min(count, start + size))
    for (let i = 0; i < stripe.length; i++) {
      const id = stripe[i]! % 2 ** 20
      stripe[i] = Math.round((points[(order ? order[id]! : id) * SAMPLE_SIZE + 1]! / 8) * 1048575) * 2 ** 20 + id
    }
    stripe.sort()
  }
  return Uint32Array.from(keys, (key) => key % 2 ** 20)
}

function pack(cloud: Cloud, order: Uint32Array, ranks: Float32Array, mix: Uint32Array, count: number): Grains {
  const data = new ArrayBuffer(count * STRIDE)
  const places = new Int16Array(data)
  const signed = new Int8Array(data)
  const bytes = new Uint8Array(data)
  let [halfWidth, halfDepth, height] = [0, 0, 0]
  for (let i = 0; i < count; i++) {
    const grain = mix[i]!
    const from = order[grain]!
    const p = from * SAMPLE_SIZE
    const [x, y, z] = [cloud.points[p]!, cloud.points[p + 1]!, cloud.points[p + 2]!]
    if (cloud.kinds[from] !== KIND.dust) {
      halfWidth = Math.max(halfWidth, Math.abs(x))
      halfDepth = Math.max(halfDepth, Math.abs(z))
      height = Math.max(height, y)
    }
    for (const [k, value] of [x, y, z].entries()) places[i * 8 + k] = Math.round(Math.min(1, Math.max(-1, value / RANGE)) * 32767)
    places[i * 8 + 3] = Math.round(ranks[grain]! * 32767)
    for (let k = 0; k < 3; k++) signed[i * STRIDE + 8 + k] = Math.round(cloud.points[p + 3 + k]! * 127)
    signed[i * STRIDE + 11] = Math.round(cloud.ambient[from]! * 127)
    bytes[i * STRIDE + 12] = Math.round(cloud.shadow[from]! * 255)
    bytes[i * STRIDE + 13] = Math.round(Math.min(1, cloud.points[p + 6]! / 1.5) * 255)
    bytes[i * STRIDE + 14] = cloud.kinds[from]!
  }
  return { data, size: Math.sqrt(cloud.area), halfWidth, halfDepth, height }
}

// Пылинки висят в воздухе и дают глубину; они не строят сооружения
function addDust(cloud: Cloud, from: number, count: number, random: () => number) {
  for (let i = from; i < count; i++) {
    cloud.points.set([(random() - 0.5) * 9, random() * 4.2, (random() - 0.35) * 8, 0, 0.5, 0.8, 1], i * SAMPLE_SIZE)
    cloud.shadow[i] = cloud.ambient[i] = 1
    cloud.kinds[i] = KIND.dust
  }
}

function looks(aspect: number): Record<Era, Look> {
  const portrait = aspect < PORTRAIT_ASPECT
  return {
    hourglass: { yaw: 0, cull: false, surfaces: hourglassSand(), stream: 0.08 },
    pyramid: { yaw: portrait ? 0.72 : 0.6, cull: true, surfaces: portrait ? pyramid().slice(0, 27 * 8) : pyramid() },
    temple: { yaw: portrait ? -0.5 : -0.62, cull: true, surfaces: temple() },
    castle: { yaw: portrait ? 0.42 : 0.5, cull: true, surfaces: castle() },
    locomotive: { yaw: portrait ? 0.95 : 0.6, cull: true, surfaces: locomotive(!portrait) },
    wave: { yaw: 0, cull: false, surfaces: wave(Math.min(7.6, Math.max(1.9, aspect * 2.6))), coarse: 1.6 },
  }
}

// По шагу на эпоху: между шагами браузер успевает ответить на нажатия, главный поток не занят надолго
export function* bakeEras({ count, aspect }: Layout): Generator<void, Baked> {
  const random = createRandom(SEED)
  const dust = Math.round(count * DUST_SHARE)
  const solid = count - dust
  const all = looks(aspect)
  const mix = new Uint32Array(count)
  for (let i = 0; i < count; i++) mix[i] = i
  // Общая случайная перестановка: любые первые N песчинок равномерно покрывают каждую фигуру
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[mix[i], mix[j]] = [mix[j]!, mix[i]!]
  }

  const clouds: { cloud: Cloud; order: Uint32Array; ranks: Float32Array }[] = []
  for (const era of ERAS) {
    const cloud = bakeCloud(all[era], solid, random)
    const full: Cloud = {
      area: cloud.area * (all[era].coarse ?? 1) ** 2,
      points: new Float32Array(count * SAMPLE_SIZE), shadow: new Float32Array(count), ambient: new Float32Array(count), kinds: new Uint8Array(count),
    }
    full.points.set(cloud.points)
    full.shadow.set(cloud.shadow)
    full.ambient.set(cloud.ambient)
    full.kinds.set(cloud.kinds)
    addDust(full, solid, count, createRandom(SEED))
    const order = new Uint32Array(count)
    for (let i = 0; i < count; i++) order[i] = i
    const previous = clouds.at(-1)
    if (previous) {
      // Пирамиду песок насыпает снизу вверх, дальше сооружения сменяет фронт поперёк кадра
      const direction = sweepOf(clouds.length - 1)
      const leaving = direction ? swept(previous.cloud, solid, direction, previous.order) : layered(previous.cloud, solid, -1, previous.order)
      const arriving = direction ? swept(full, solid, direction) : layered(full, solid, 1)
      for (let i = 0; i < solid; i++) {
        order[leaving[i]!] = arriving[i]!
        previous.ranks[leaving[i]!] = i / solid
      }
    }
    clouds.push({ cloud: full, order, ranks: new Float32Array(count) })
    yield
  }

  const grains = {} as Record<Era, Grains>
  for (const [i, era] of ERAS.entries()) {
    const { cloud, order, ranks } = clouds[i]!
    grains[era] = pack(cloud, order, ranks, mix, count)
    yield
  }
  const seeds = new Uint8Array(count * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.floor(random() * 256)
  return { grains, seeds, count }
}
