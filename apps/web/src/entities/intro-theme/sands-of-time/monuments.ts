// Четыре эпохи из песка. Единица — примерно половина высоты сооружения, основание стоит на y = 0
import { box, hash, lathe, masonry, placed, quad, triangle, type Surface, type Vec3 } from './surfaces'

const TAU = Math.PI * 2
const DARK = 0.2

// Великая пирамида: пропорции Гизы (высота ≈ 0,64 основания), ступени каменных рядов, позади — малые пирамиды
function pyramidBody(half: number, courses: number): Surface[] {
  const height = half * 1.272
  const step = height / courses
  const run = half / courses
  return Array.from({ length: courses }, (_, i) => {
    const w = half - run * i
    const inner = w - run
    const y = step * i
    const riser = { shade: masonry(step * 1.0001, step * 1.9), density: 1.1 }
    return [
      quad([-w, y, w], [2 * w, 0, 0], [0, step, 0], riser),
      quad([w, y, w], [0, 0, -2 * w], [0, step, 0], riser),
      quad([-w, y, -w], [0, 0, 2 * w], [0, step, 0], riser),
      quad([w, y, -w], [-2 * w, 0, 0], [0, step, 0], riser),
      ...[0, 1, 2, 3].flatMap((side) => placed([
        quad([-w, y + step, w], [2 * w, 0, 0], [0, 0, inner - w]),
      ], { yaw: (side * Math.PI) / 2 })),
    ]
  }).flat()
}

export function pyramid(withSmall: boolean): Surface[] {
  const main = pyramidBody(1.75, 27)
  if (!withSmall) return main
  return [
    ...main,
    ...placed(pyramidBody(0.62, 11), { x: 2.45, z: -1.5 }),
    ...placed(pyramidBody(0.42, 8), { x: 2.75, z: 0.35 }),
  ]
}

// Дорический периптер: три ступени, 6 × 11 колонн с каннелюрами и энтазисом, триглифы, фронтон, черепица
export function temple(): Surface[] {
  const COLUMNS_FRONT = 6
  const COLUMNS_SIDE = 11
  const SPACING = 0.46
  const halfX = ((COLUMNS_FRONT - 1) / 2) * SPACING
  const halfZ = ((COLUMNS_SIDE - 1) / 2) * SPACING
  const floor = 0.27
  const shaft = 1.12
  const beam = floor + shaft + 0.13
  const surfaces: Surface[] = []
  for (let i = 0; i < 3; i++) {
    const grow = 0.24 + (2 - i) * 0.13
    surfaces.push(...box(0, i * 0.09, 0, (halfX + grow) * 2, 0.09, (halfZ + grow) * 2, { shade: masonry(0.0901, 0.34) }))
  }
  const column = (x: number, z: number) => surfaces.push(
    ...lathe([x, floor, z], [[0.132, 0], [0.13, 0.4], [0.119, 0.8], [0.103, shaft]], { flutes: 16, density: 1.5 }),
    ...lathe([x, floor, z], [[0.103, shaft], [0.125, shaft + 0.02], [0.165, shaft + 0.07]], { density: 1.5 }),
    ...box(x, floor + shaft + 0.07, z, 0.34, 0.06, 0.34, { density: 1.4 }),
  )
  for (let i = 0; i < COLUMNS_FRONT; i++) for (const z of [-halfZ, halfZ]) column(-halfX + i * SPACING, z)
  for (let i = 1; i < COLUMNS_SIDE - 1; i++) for (const x of [-halfX, halfX]) column(x, -halfZ + i * SPACING)

  const [bx, bz] = [halfX + 0.13, halfZ + 0.13]
  surfaces.push(
    // Целла за колоннадой, вход в тени
    ...box(0, floor, 0, halfX * 1.15, shaft + 0.1, halfZ * 1.6, { shade: masonry(0.14, 0.3) }),
    quad([-0.2, floor, halfZ * 0.8 + 0.01], [0.4, 0, 0], [0, 0.85, 0], { shade: () => DARK, density: 1.5 }),
    ...box(0, beam, 0, bx * 2, 0.15, bz * 2),
    ...box(0, beam + 0.15, 0, bx * 2 + 0.03, 0.025, bz * 2 + 0.03),
    ...box(0, beam + 0.175, 0, bx * 2 - 0.02, 0.17, bz * 2 - 0.02, { shade: () => 0.74 }),
    ...box(0, beam + 0.345, 0, bx * 2 + 0.2, 0.06, bz * 2 + 0.2),
  )
  const triglyph = (x: number, z: number, along: boolean) => surfaces.push(
    ...box(x, beam + 0.175, z, along ? 0.12 : 0.05, 0.17, along ? 0.05 : 0.12, {
      density: 2, shade: (u) => ((u / 0.04) % 1 < 0.25 ? 0.5 : 1.1),
    }),
  )
  for (let i = 0; i <= (COLUMNS_FRONT - 1) * 2; i++) for (const z of [-bz, bz]) triglyph(-halfX + (i * SPACING) / 2, z, true)
  for (let i = 0; i <= (COLUMNS_SIDE - 1) * 2; i++) for (const x of [-bx, bx]) triglyph(x, -halfZ + (i * SPACING) / 2, false)

  const eaves = beam + 0.405
  const ridge = eaves + 0.5
  const [rx, rz] = [bx + 0.1, bz + 0.1]
  const tiles = { shade: (along: number) => ((along / 0.13) % 1 < 0.22 ? 1.12 : 0.86) }
  surfaces.push(
    quad([rx, eaves, rz], [0, 0, -2 * rz], [-rx, ridge - eaves, 0], tiles),
    quad([-rx, eaves, -rz], [0, 0, 2 * rz], [rx, ridge - eaves, 0], tiles),
  )
  for (const side of [1, -1]) {
    const z = side * (rz - 0.12)
    const face: [Vec3, Vec3, Vec3] = [[-rx * side, eaves, z], [rx * side, eaves, z], [0, ridge, z]]
    surfaces.push(triangle(...face, { shade: () => 0.72 }))
    // Наклонный карниз выступает над фронтоном
    for (const end of [-1, 1]) {
      const slope: Vec3 = [-end * rx, ridge - eaves, 0]
      const front = side * rz
      surfaces.push(
        quad([end * rx, eaves - 0.01, front], end * side < 0 ? slope : [0, 0.075, 0], end * side < 0 ? [0, 0.075, 0] : slope, { density: 2 }),
        quad([end * rx, eaves + 0.066, front], end * side > 0 ? [0, 0, -side * 0.12] : slope, end * side > 0 ? slope : [0, 0, -side * 0.12], { density: 1.5 }),
      )
    }
  }
  return surfaces
}

const CASTLE_STONE = masonry(0.075, 0.15)

// Каменная стена с бойницами: узкие тёмные щели через равные промежутки
function loopholes(spacing: number, bottom: number): (along: number, up: number) => number {
  return (along, up) => {
    const offset = Math.abs((((along / spacing) % 1) + 1) % 1 - 0.5) * spacing
    return offset < 0.017 && up > bottom && up < bottom + 0.16 ? DARK : CASTLE_STONE(along, up)
  }
}

// Круглая башня: расширение к боевому ходу на машикулях и зубцы
function roundTower(x: number, z: number, radius: number, height: number, roof = 0): Surface[] {
  const MERLONS = Math.max(6, Math.round((radius * TAU) / 0.2))
  const wide = radius * 1.16
  const center: Vec3 = [x, 0, z]
  const surfaces = [
    ...lathe(center, [[radius * 1.12, 0], [radius, 0.2], [radius, height - 0.2]], { shade: loopholes((radius * TAU) / 4, height * 0.45) }),
    ...lathe(center, [[radius, height - 0.2], [wide, height - 0.1]], { shade: (along) => ((along / 0.07) % 1 < 0.45 ? 0.35 : 1.05), density: 1.3 }),
    ...lathe(center, [[wide, height - 0.1], [wide, height]], { shade: CASTLE_STONE }),
    ...lathe(center, [[wide, height], [0, height]]),
  ]
  for (let i = 0; i < MERLONS; i++) {
    const from = (i / MERLONS) * TAU
    const arc = { from, to: from + (TAU / MERLONS) * 0.58, density: 1.6 }
    surfaces.push(
      ...lathe(center, [[wide, height], [wide, height + 0.13], [wide - 0.07, height + 0.13]], arc),
      ...lathe(center, [[wide - 0.07, height + 0.13], [wide - 0.0701, height]], arc),
    )
  }
  if (roof) {
    surfaces.push(...lathe(center, [[radius * 0.98, height + 0.04], [radius * 0.5, height + roof * 0.52], [0.012, height + roof]], {
      shade: (_, up) => (((up - height) / 0.07) % 1 < 0.2 ? 0.55 : 0.8),
    }))
  }
  return surfaces
}

// Прямая стена с зубцами с наружной стороны
function crenellated(x: number, z: number, sizeX: number, sizeZ: number, base: number, height: number, wall = CASTLE_STONE): Surface[] {
  const surfaces = box(x, base, z, sizeX, height - base, sizeZ, { shade: wall })
  const STEP = 0.2
  const THICK = 0.07
  for (const along of [true, false]) {
    const size = along ? sizeX : sizeZ
    const count = Math.max(1, Math.round((size - 0.1) / STEP))
    for (let i = 0; i <= count; i++) {
      const offset = -size / 2 + 0.055 + (i * (size - 0.11)) / count
      for (const side of [-1, 1]) {
        const edge = side * ((along ? sizeZ : sizeX) / 2 - THICK / 2)
        surfaces.push(...box(x + (along ? offset : edge), height, z + (along ? edge : offset), along ? 0.11 : THICK, 0.13, along ? THICK : 0.11, { density: 1.6 }))
      }
    }
  }
  return surfaces
}

// Стрельчатая арка ворот с опускной решёткой
function gate(width: number, height: number): (along: number, up: number) => number {
  return (along, up) => {
    const x = Math.abs(along - width / 2) / (width / 2)
    const inside = up < height * (0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - x ** 1.5))) && x < 0.92
    if (!inside) return 1.12
    return (along / 0.052) % 1 < 0.28 || (up / 0.075) % 1 < 0.22 ? 0.62 : 0.1
  }
}

// Замок XIII века: крепостная стена, угловые башни, надвратные башни и донжон
export function castle(): Surface[] {
  const [hx, hz] = [1.65, 1.25]
  const wall = 0.82
  const body = [
    ...crenellated(0, hz, hx * 2, 0.2, 0, wall, loopholes(0.42, 0.36)),
    ...crenellated(0, -hz, hx * 2, 0.2, 0, wall),
    ...crenellated(hx, 0, 0.2, hz * 2, 0, wall, loopholes(0.42, 0.36)),
    ...crenellated(-hx, 0, 0.2, hz * 2, 0, wall, loopholes(0.42, 0.36)),
    ...roundTower(hx, hz, 0.34, 1.3),
    ...roundTower(-hx, hz, 0.34, 1.3),
    ...roundTower(hx, -hz, 0.34, 1.42, 0.72),
    ...roundTower(-hx, -hz, 0.34, 1.42, 0.72),
    // Въезд между двумя башнями
    ...roundTower(-0.38, hz + 0.16, 0.22, 1.12),
    ...roundTower(0.38, hz + 0.16, 0.22, 1.12),
    ...crenellated(0, hz + 0.12, 0.5, 0.3, 0, 1.0),
    quad([-0.2, 0, hz + 0.28], [0.4, 0, 0], [0, 0.62, 0], { shade: gate(0.4, 0.62), density: 2 }),
    // Донжон
    ...crenellated(0, -0.3, 1.12, 0.96, 0, 2.05, loopholes(0.37, 1.35)),
    ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => roundTower(x * 0.56, -0.3 + z * 0.48, 0.15, 2.3))),
  ]
  const MOUND = 0.2
  return [
    ...placed(body, { y: MOUND }),
    // Холм без ровной кромки: к краю песка всё меньше
    ...lathe([0, 0, 0], [[3.1, 0], [2.6, 0.07], [2.25, 0.17], [2, MOUND], [0, MOUND]], {
      shade: (along, up) => (up < 0.08 && hash(along * 7, up * 91) > up / 0.08 ? 0 : 0.62 + 0.25 * hash(Math.floor(along * 9), Math.floor(up * 40))),
      density: 0.6,
    }),
  ]
}

function wheel(x: number, z: number, radius: number, spokes: number): Surface[] {
  const y = radius + 0.1
  const thick = 0.075
  const rim = radius * 0.84
  const outside = Math.sign(z)
  const surfaces = [
    ...lathe([x, y, z], [[rim, -thick / 2], [radius, -thick / 2], [radius, thick / 2], [rim, thick / 2]], { axis: 'z', density: 2.2 }),
    ...lathe([x, y, z], [[rim, thick / 2], [rim - 0.001, -thick / 2]], { axis: 'z', density: 1.5 }),
    ...lathe([x, y, z], [[radius * 0.2, -thick], [radius * 0.2, thick], [0, thick]], { axis: 'z', density: 2.5 }),
    ...lathe([x, y, z], [[0, -thick], [radius * 0.2, -thick]], { axis: 'z', density: 2.5 }),
  ]
  const width = 0.036
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * TAU
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const along: Vec3 = [c * rim, s * rim, 0]
    const across: Vec3 = [-s * width, c * width, 0]
    const start: Vec3 = [x - across[0] / 2, y - across[1] / 2, z + outside * 0.02]
    surfaces.push(outside > 0 ? quad(start, along, across, { density: 3 }) : quad(start, across, along, { density: 3 }))
  }
  return surfaces
}

// Пар над трубой: рыхлые клубы, к хвосту они шире и реже
function steam(): Surface {
  const PUFFS = 6
  return {
    area: 2.6,
    sample(u, v, out) {
      const along = u ** 0.8 * PUFFS
      const puff = Math.floor(along)
      const angle = v * TAU
      const height = hash(u * 71, v * 13) * 2 - 1
      const radius = (0.1 + puff * 0.05) * (0.75 + 0.35 * hash(u * 17, v * 93) ** 2)
      const ring = Math.sqrt(1 - height * height)
      const [nx, ny, nz] = [ring * Math.cos(angle), height, ring * Math.sin(angle)]
      out.set([1.36 - puff * 0.1 - puff * puff * 0.035 + nx * radius, 2.42 + puff * 0.1 + ny * radius * 0.85, nz * radius, nx, ny, nz, 1.1])
    },
  }
}

// Паровоз типа 2-2-0 середины XIX века: высокая труба, сухопарник, фонарь, спицевые колёса, скотоотбойник
export function locomotive(withTender: boolean): Surface[] {
  const AXIS = 1.12
  const SIDE = 0.43
  const bands = (along: number, up: number) => ((up + 10) % 0.38 < 0.045 ? 1.25 : 0.92 + 0.05 * hash(Math.floor(along * 8), Math.floor(up * 5)))
  const plate = () => 0.9
  const cabWindow = (width: number) => (along: number, up: number) => {
    const inside = up > 0.5 && up < 0.88
    const u = (along / width) * 2
    return inside && u % 1 > 0.16 && u % 1 < 0.84 ? 0.1 : 0.95
  }
  const surfaces: Surface[] = [
    // Котёл, дымовая камера с дверцей
    ...lathe([0, AXIS, 0], [[0.36, -0.8], [0.36, 1.12]], { axis: 'x', shade: bands }),
    ...lathe([0, AXIS, 0], [[0.36, 1.12], [0.395, 1.12], [0.395, 1.62], [0.34, 1.66], [0.27, 1.66]], { axis: 'x', density: 1.3, shade: () => 0.78 }),
    ...lathe([0, AXIS, 0], [[0.27, 1.66], [0.26, 1.7], [0.07, 1.72], [0.06, 1.77], [0, 1.77]], { axis: 'x', density: 1.8, shade: () => 1.05 }),
    // Труба-«тюльпан»
    ...lathe([1.38, 0, 0], [[0.17, 1.46], [0.12, 1.55], [0.12, 1.86], [0.27, 2.14], [0.285, 2.2], [0.2, 2.34], [0.13, 2.34], [0, 2.3]], { density: 1.6 }),
    // Сухопарник, песочница, колокол
    ...lathe([-0.2, 0, 0], [[0.21, 1.42], [0.17, 1.5], [0.17, 1.76], [0.13, 1.86], [0.05, 1.92], [0, 1.93]], { density: 1.6 }),
    ...lathe([0.75, 0, 0], [[0.18, 1.42], [0.14, 1.49], [0.14, 1.65], [0.09, 1.74], [0, 1.77]], { density: 1.6 }),
    ...lathe([0.3, 0, 0], [[0.09, 1.52], [0.06, 1.6], [0.04, 1.66], [0, 1.68]], { density: 2.4 }),
    // Фонарь
    ...box(1.68, 1.5, 0, 0.2, 0.24, 0.22, { density: 2 }),
    ...lathe([1.78, 1.62, 0], [[0.085, 0], [0.085, 0.03], [0, 0.03]], { axis: 'x', density: 3, shade: () => 1.4 }),
    // Рама, площадка вдоль котла, буферный брус
    ...box(-0.05, 0.6, 0, 3.4, 0.1, 0.62, { shade: () => 0.65 }),
    ...[-1, 1].flatMap((side) => box(0.2, 0.86, side * 0.45, 2.5, 0.035, 0.2, { density: 1.6 })),
    ...box(1.74, 0.46, 0, 0.12, 0.2, 1.04, { density: 1.5 }),
    // Топка и будка машиниста
    ...box(-1.0, 0.62, 0, 0.6, 0.55, 0.66, { shade: plate }),
    quad([-1.75, 0.72, 0.5], [0.95, 0, 0], [0, 1.1, 0], { shade: cabWindow(0.95), density: 1.6 }),
    quad([-0.8, 0.72, -0.5], [-0.95, 0, 0], [0, 1.1, 0], { shade: cabWindow(0.95), density: 1.6 }),
    quad([-0.8, 0.72, 0.5], [0, 0, -1], [0, 1.1, 0], { shade: cabWindow(1), density: 1.6 }),
    ...lathe([0, 1.25, 0], [[0.8, -1.86], [0.8, -0.66], [0.75, -0.66]], { axis: 'x', from: -0.78, to: 0.78, density: 1.4 }),
  ]
  for (const side of [-1, 1]) {
    const z = side * SIDE
    surfaces.push(
      ...wheel(-0.32, z, 0.46, 14),
      ...wheel(-1.32, z, 0.46, 14),
      ...wheel(0.88, z, 0.22, 9),
      ...wheel(1.42, z, 0.22, 9),
      // Цилиндр, поршневой шток и спарник
      ...lathe([0, 0.62, side * 0.56], [[0, 0.9], [0.13, 0.9], [0.13, 1.42], [0, 1.42]], { axis: 'x', density: 2.2 }),
      ...box(0.3, 0.6, side * 0.56, 1.25, 0.045, 0.04, { density: 3 }),
      ...box(-0.82, 0.38, side * 0.53, 1.06, 0.06, 0.04, { density: 3 }),
    )
    // Скотоотбойник: наклонные прутья сходятся к носу
    const BARS = 6
    for (let i = 0; i < BARS; i++) {
      const at = side * (0.04 + (i / BARS) * 0.46)
      const bottom: Vec3 = [2.42 - Math.abs(at) * 0.85, 0.12, at]
      const slope: Vec3 = [1.8 - bottom[0], 0.42, at * 0.2]
      surfaces.push(quad(bottom, [0, 0, -0.045], slope, { density: 3 }), quad(bottom, [-0.05, 0, 0], slope, { density: 1.5 }), quad(bottom, slope, [-0.05, 0, 0], { density: 1.5 }))
    }
    surfaces.push(...box(2.18, 0.1, side * 0.24, 0.05, 0.05, 0.52, { density: 2 }))
  }
  if (withTender) {
    surfaces.push(
      ...box(-2.62, 0.62, 0, 1.36, 0.72, 0.92, { shade: (along, up) => (up > 0.62 ? 1.2 : along % 0.3 < 0.03 ? 0.6 : 0.92) }),
      ...box(-2.62, 0.5, 0, 1.46, 0.12, 0.8, { shade: () => 0.65 }),
      ...lathe([-2.62, 1.34, 0], [[0.42, 0], [0.3, 0.13], [0, 0.2]], { shade: (a, u) => 0.4 + 0.4 * hash(Math.floor(a * 14), Math.floor(u * 14)) }),
      ...[-1, 1].flatMap((side) => [-3.05, -2.2].flatMap((x) => wheel(x, side * SIDE, 0.24, 9))),
    )
  }
  const [railFrom, railTo] = [withTender ? -3.5 : -2.1, 2.7]
  for (const side of [-1, 1]) surfaces.push(...box((railFrom + railTo) / 2, 0.045, side * SIDE, railTo - railFrom, 0.055, 0.05, { density: 1.6 }))
  for (let x = railFrom + 0.1; x < railTo; x += 0.3) surfaces.push(...box(x, 0, 0, 0.13, 0.045, 1.3, { shade: () => 0.6 }))
  surfaces.push(steam())
  return surfaces
}

// Профиль гребня (z, y): пологая спина, завиток вперёд, вогнутая передняя сторона
const WAVE_PROFILE = [
  [-1.5, 0.95], [-1, 1.42], [-0.6, 1.8], [0, 2.18], [0.55, 2.2], [0.95, 1.95], [1.08, 1.62], [0.98, 1.42],
  [0.78, 1.62], [0.42, 1.68], [0.12, 1.36], [0.08, 0.85], [0.36, 0.38], [1, 0.12], [2.2, 0.02],
] as const

function spline(points: readonly (readonly [number, number])[], t: number): [number, number] {
  const at = Math.min(points.length - 1.0001, Math.max(0, t * (points.length - 1)))
  const i = Math.floor(at)
  const f = at - i
  const [a, b, c, d] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!]
  const axis = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)
  return [axis(0), axis(1)]
}

// Песчаная волна во всю ширину кадра
export function wave(halfWidth: number): Surface[] {
  const STEP = 0.004
  const point = (u: number, v: number): Vec3 => {
    const x = (u * 2 - 1) * halfWidth
    const [z, y] = spline(WAVE_PROFILE, v)
    const crest = 0.86 + 0.16 * Math.sin(x * 0.9 + 0.7) + 0.07 * Math.sin(x * 2.3)
    const ripple = 0.018 * Math.sin(v * 95 + x * 3 + Math.sin(x * 2) * 2)
    return [x, Math.max(0.01, y * crest + ripple), z + 0.45 * Math.sin(x * 0.75) + ripple]
  }
  return [
    {
      area: 40,
      sample(u, v, out) {
        const p = point(u, v)
        const du = point(u + STEP, v)
        const dv = point(u, v + STEP)
        const a: Vec3 = [du[0] - p[0], du[1] - p[1], du[2] - p[2]]
        const b: Vec3 = [dv[0] - p[0], dv[1] - p[1], dv[2] - p[2]]
        const n: Vec3 = [a[2] * b[1] - a[1] * b[2], a[0] * b[2] - a[2] * b[0], a[1] * b[0] - a[0] * b[1]]
        const size = Math.hypot(...n) || 1
        for (let i = 0; i < 3; i++) {
          out[i] = p[i]!
          out[i + 3] = n[i]! / size
        }
        out[6] = 0.95 + 0.12 * Math.sin(v * 95 + p[0] * 3 + Math.sin(p[0] * 2) * 2)
      },
    },
    // Брызги песка над гребнем
    {
      area: 1.4,
      sample(u, v, out) {
        const p = point(u, 0.2 + 0.2 * v)
        const lift = hash(u * 91, v * 57) ** 3
        out.set([p[0] - lift * 0.3, p[1] + lift * 0.5, p[2] + lift * 0.25, 0, 0.8, 0.6, 1.1])
      },
    },
  ]
}
