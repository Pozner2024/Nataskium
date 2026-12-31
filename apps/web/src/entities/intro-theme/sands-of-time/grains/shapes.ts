// Постройки из простых тел: ось z смотрит вверх, размеры в единицах сцены, как в исходниках Blender
export const MONUMENTS = ['pyramid', 'temple', 'castle', 'locomotive'] as const
export type Monument = typeof MONUMENTS[number]

export type Solid = {
  // По девять чисел на треугольник
  corners: Float32Array
  // 1 — тёмная щель бойницы
  dark: Uint8Array
}

type Point = readonly [number, number, number]
type Turn = (x: number, y: number, z: number) => Point
type Options = { dark?: boolean; turn?: Turn }

const TAU = Math.PI * 2
const DRUM_SIDES = 40
const FLUTES = 16
const COLUMN_SIDES = FLUTES * 8

const aroundY = (angle: number): Turn => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return (x, y, z) => [x * c + z * s, y, z * c - x * s]
}
const aroundZ = (angle: number): Turn => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return (x, y, z) => [x * c - y * s, x * s + y * c, z]
}
const alongX: Turn = (x, y, z) => [z, y, -x]
const alongY: Turn = (x, y, z) => [x, -z, y]
const upright: Turn = (x, y, z) => [x, y, z]

function createBuilder() {
  const corners: number[] = []
  const dark: number[] = []

  function face(points: readonly Point[], isDark = false) {
    for (let i = 2; i < points.length; i++) {
      corners.push(...points[0]!, ...points[i - 1]!, ...points[i]!)
      dark.push(isDark ? 1 : 0)
    }
  }

  function box(x: number, y: number, z: number, width: number, depth: number, height: number, { dark: isDark, turn = upright }: Options = {}) {
    const at = (i: number, j: number, k: number): Point => {
      const [dx, dy, dz] = turn((i * width) / 2, (j * depth) / 2, (k * height) / 2)
      return [x + dx, y + dy, z + dz]
    }
    for (const side of [-1, 1]) {
      const order = side > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const : [[-1, -1], [-1, 1], [1, 1], [1, -1]] as const
      face(order.map(([a, b]) => at(side, a, b)), isDark)
      face(order.map(([a, b]) => at(b, side, a)), isDark)
      face(order.map(([a, b]) => at(a, b, side)), isDark)
    }
  }

  // Тело вращения по профилю «радиус — высота», с крышками
  function lathe(x: number, y: number, z: number, profile: readonly (readonly [number, number])[], sides = DRUM_SIDES, turn = upright, flute?: (angle: number, row: number) => number) {
    const ring = ([radius, height]: readonly [number, number], row: number) => Array.from({ length: sides }, (_, i): Point => {
      const angle = (TAU * i) / sides
      const r = radius - (flute?.(angle, row) ?? 0)
      const [dx, dy, dz] = turn(r * Math.cos(angle), r * Math.sin(angle), height)
      return [x + dx, y + dy, z + dz]
    })
    const rings = profile.map(ring)
    rings.slice(1).forEach((upper, row) => {
      const lower = rings[row]!
      upper.forEach((_, i) => {
        const next = (i + 1) % sides
        face([lower[i]!, lower[next]!, upper[next]!, upper[i]!])
      })
    })
    face(rings[rings.length - 1]!)
    face([...rings[0]!].reverse())
  }

  const drum = (x: number, y: number, z: number, radius: number, height: number, top = radius) => lathe(x, y, z, [[radius, 0], [top, height]])
  const cylinder = (x: number, y: number, z: number, radius: number, length: number, turn: Turn, sides = DRUM_SIDES) =>
    lathe(x, y, z, [[radius, -length / 2], [radius, length / 2]], sides, turn)

  function hoop(x: number, y: number, z: number, radius: number, width: number) {
    const [around, across] = [36, 8]
    const at = (i: number, j: number): Point => {
      const [a, b] = [(TAU * i) / around, (TAU * j) / across]
      const r = radius + width * Math.cos(b)
      return [x + r * Math.cos(a), y - width * Math.sin(b), z + r * Math.sin(a)]
    }
    for (let i = 0; i < around; i++) {
      for (let j = 0; j < across; j++) face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)])
    }
  }

  return { box, lathe, drum, cylinder, hoop, face, build: (): Solid => ({ corners: new Float32Array(corners), dark: new Uint8Array(dark) }) }
}

function pyramid(): Solid {
  const { box, build } = createBuilder()
  const steps = 39
  const course = 0.283
  // Ряды кладки: ядро и камни на двух видимых гранях, каждый чуть выступает по-своему
  for (let i = 0; i < steps; i++) {
    const width = 16.1 * (1 - i / steps)
    const z = 0.145 + i * course
    const core = width - 0.16
    box(-0.8, 6, z, core, core, 0.291)
    // Чётность чередуется: швы соседних рядов не совпадают
    const count = Math.max(1, 2 * Math.round(width / 1.24) + (i % 2))
    const step = width / count
    for (let k = 0; k < count; k++) {
      const along = (k + 0.5) * step - width / 2
      const out = 0.05 + 0.07 * Math.abs(Math.sin(i * 12.9 + k * 78.2))
      const size = step - 0.05
      box(-0.8 + along, 6 - core / 2 - out / 2, z, size, out, course - 0.045)
      box(-0.8 + core / 2 + out / 2, 6 + along, z, out, size, course - 0.045)
    }
  }
  return build()
}

function temple(): Solid {
  const { box, lathe, face, build } = createBuilder()
  for (let i = 0; i < 4; i++) box(0, 6.4, 0.15 + i * 0.3, 14.4 - i * 0.62, 16.9 - i * 0.62, 0.3)
  box(0, 6.4, 4.14, 6.9, 9.2, 5.9)

  const shaft = [[0.66, 1.15], [0.65, 1.32], [0.63, 2.1], [0.58, 4.5], [0.49, 6.38], [0.55, 6.42], [0.55, 6.52], [0.52, 6.54], [0.6, 6.66], [0.69, 6.78], [0.71, 6.9]] as const
  // Желобков меньше, чем у настоящей дорической колонны: иначе на экране они тоньше песчинки
  const flute = (angle: number, row: number) => (row < 5 ? 0.075 * Math.abs(Math.sin(FLUTES * angle / 2)) : 0)
  const front = [-5, -3, -1, 1, 3, 5].flatMap((x) => [[x, 0], [x, 12.8]] as const)
  const sides = [-5, 5].flatMap((x) => [1, 2, 3, 4].map((i) => [x, i * 2.56] as const))
  for (const [x, y] of [...front, ...sides]) {
    lathe(x, y, 0, shaft, COLUMN_SIDES, upright, flute)
    box(x, y, 7, 1.46, 1.46, 0.24)
  }

  for (const [z, width, height] of [[7.39, 10.86, 0.55], [7.72, 11.65, 0.12], [8.11, 11.36, 0.74], [8.52, 11.72, 0.14], [8.71, 12.2, 0.23]] as const) {
    box(0, 6.4, z, width, width + 2.8, height)
  }
  for (const j of [-1, 0, 1]) {
    for (let i = 0; i < 12; i++) box(i - 5.5 + j * 0.155, -0.757, 8.12, 0.115, 0.15, 0.68)
    for (let i = 0; i < 15; i++) box(5.72, i - 0.6 + j * 0.155, 8.12, 0.15, 0.115, 0.68)
  }
  const gable = (y: number): [Point, Point, Point] => [[-6, y, 8.8], [6, y, 8.8], [0, y, 10.73]]
  const [near, far] = [gable(-0.8), gable(13.6)]
  face(near)
  face([far[2], far[1], far[0]])
  face([near[1], far[1], far[2], near[2]])
  face([near[0], near[2], far[2], far[0]])
  for (const side of [-1, 1]) {
    box(side * 3.04, 6.4, 9.83, 6.48, 15.2, 0.2, { turn: aroundY(side * 0.312) })
    box(side * 3.04, -1.19, 9.77, 6.53, 0.23, 0.32, { turn: aroundY(side * 0.312) })
  }
  return build()
}

function castle(): Solid {
  const { box, drum, build } = createBuilder()

  function tower(x: number, y: number, radius: number, height: number, spire = 0) {
    drum(x, y, 0, radius * 1.17, 1.35, radius)
    drum(x, y, 1.32, radius, height - 1.32)
    for (const z of [1.32, height - 1, height - 0.76, height - 0.14]) drum(x, y, z, radius + 0.055, 0.105)
    drum(x, y, height - 0.69, radius, 0.52, radius + 0.18)
    drum(x, y, height - 0.19, radius + 0.19, 0.29)
    if (spire) {
      drum(x, y, height + 0.09, radius + 0.25, 0.32, radius + 0.02)
      drum(x, y, height + 0.4, radius + 0.02, spire, 0.06)
      drum(x, y, height + 0.38 + spire, 0.09, 0.38, 0.01)
    } else {
      for (let i = 0; i < 12; i++) {
        const angle = (i * TAU) / 12
        const r = radius + 0.02
        box(x + r * Math.cos(angle), y + r * Math.sin(angle), height + 0.34, 0.34, 0.38, 0.48, { turn: aroundZ(angle) })
      }
    }
    for (let i = 0; i < 8; i++) {
      const angle = (i * TAU) / 8
      const r = radius + 0.008
      box(x + r * Math.cos(angle), y + r * Math.sin(angle), height - 1.86, 0.05, 0.17, 0.79, { dark: true, turn: aroundZ(angle) })
    }
  }

  function wall(x: number, y: number, length: number, height: number, isSide = false) {
    for (const [z, width, along, thick] of [[height / 2, 0.67, length, height], [height - 0.18, 0.88, length, 0.24], [1, 0.81, length, 0.16]] as const) {
      box(x, y, z, isSide ? width : along, isSide ? along : width, thick)
    }
    for (let d = -length / 2 + 0.24; d < length / 2; d += 0.85) box(isSide ? x : x + d, isSide ? y + d : y, height + 0.24, 0.48, 0.48, 0.53)
  }

  for (const x of [-5.45, 5.45]) {
    wall(x, 5, 10, 3.98, true)
    tower(x, 0, 1.29, 5.85)
    tower(x, 9, 1.13, 6.65, 2.4)
    wall(x * 0.61, 0, 4.35, 4.35)
    tower(x * 0.282, -0.42, 0.78, 5.38, 1.6)
  }
  box(0, 0.14, 4.04, 3.05, 0.78, 1.42)
  for (let i = 0; i < 11; i++) {
    const angle = (Math.PI * (i + 0.5)) / 11
    box(1.05 * Math.cos(angle), -0.38, 2.6 + 1.05 * Math.sin(angle), 0.44, 0.74, 0.297, { turn: aroundY(-angle) })
  }
  for (const x of [-0.98, 0.98]) box(x, -0.38, 1.3, 0.33, 0.74, 2.6)
  for (const x of [-0.76, 0, 0.76]) box(x, 0.12, 5.03, 0.44, 0.69, 0.58)
  box(0, 5.55, 4.38, 6.45, 5.2, 8.76)
  wall(0, 2.93, 6.4, 8.68)
  wall(3.2, 5.5, 5.2, 8.68, true)
  for (const x of [-2.96, 2.96]) tower(x, 3.1, 0.84, 8.98, 1.84)
  for (const x of [-1.4, -0.7, 0, 0.7, 1.4]) box(x, 2.565, 7.44, 0.26, 0.1, 0.92, { dark: true })
  tower(-0.65, 6, 1.56, 10.05)
  return build()
}

function locomotive(): Solid {
  const { box, drum, cylinder, hoop, build } = createBuilder()
  const back = -0.8
  for (const y of [1.35, 4.65]) {
    box(back - 0.4, y, 0.81, 19, 0.25, 0.24)
    for (const [wheel, r] of [[-7, 0.79], [-5.22, 0.79], [-2.78, 1.51], [0.46, 1.51], [3.7, 1.51], [6.67, 1]] as const) {
      const [x, z] = [back + wheel, 0.92 + r]
      hoop(x, y, z, r - 0.13, 0.15)
      hoop(x, y, z, r - 0.31, 0.065)
      cylinder(x, y, z, 0.33, 0.55, alongY)
      for (let j = 0; j < 8; j++) box(x, y, z, 2 * r - 0.21, 0.17, 0.104, { turn: aroundY((Math.PI * j) / 8) })
    }
    box(back + 0.46, y - 0.29, 2.18, 7.05, 0.17, 0.22)
    box(back - 3.52, y - 0.34, 2.5, 2.35, 0.17, 0.18, { turn: aroundY(0.35) })
  }
  box(back - 0.4, 3, 3.54, 16.3, 3.18, 0.44)
  box(back - 0.4, 3, 3.89, 16.45, 3.93, 0.19)
  cylinder(back - 1.4, 3, 5.25, 1.68, 11.44, alongX)
  for (const x of [-7.15, -6.8, -4.23, -1.62, 1.14, 3.92]) cylinder(back + x, 3, 5.25, 1.76, 0.14, alongX)
  for (const [r, x] of [[1.48, -7.3], [1.24, -7.46], [0.48, -7.57]] as const) cylinder(back + x, 3, 5.25, r, 0.19, alongX)
  for (let i = 0; i < 14; i++) {
    const angle = (TAU * i) / 14
    cylinder(back - 7.45, 3 + 1.36 * Math.cos(angle), 5.25 + 1.36 * Math.sin(angle), 0.085, 0.14, alongX, 10)
  }
  // Паровые цилиндры, поручень котла и фонарь
  for (const y of [1.0, 5.0]) {
    cylinder(back - 5.55, y, 2.55, 0.62, 1.75, alongX)
    for (const x of [-6.45, -4.65]) cylinder(back + x, y, 2.55, 0.7, 0.14, alongX)
    cylinder(back - 4.05, y, 2.55, 0.1, 1.3, alongX, 12)
  }
  cylinder(back - 1.2, 1.2, 6.05, 0.06, 10.2, alongX, 10)
  for (const x of [-6, -3, 0, 3]) box(back + x, 1.32, 6.02, 0.1, 0.34, 0.1)
  box(back - 7.35, 3, 7.05, 0.5, 0.62, 0.3)
  box(back - 7.4, 3, 7.55, 0.82, 0.86, 0.86)
  cylinder(back - 7.86, 3, 7.55, 0.36, 0.16, alongX)
  drum(back - 7.4, 3, 7.98, 0.34, 0.24, 0.12)
  for (const x of [-2.84, 0.46, 2.4]) {
    drum(back + x, 3, 6.64, 0.72, 0.28)
    drum(back + x, 3, 6.9, 0.61, 0.8, 0.54)
    drum(back + x, 3, 7.7, 0.58, 0.21, 0.31)
  }
  for (const [z, r, height, top] of [[6.72, 0.8, 0.25, 0.8], [6.94, 0.5, 1.35, 0.64], [8.29, 0.64, 1.23, 1.24], [9.52, 1.26, 0.28, 1.26], [9.8, 1.25, 0.39, 0.83]] as const) {
    drum(back - 5.7, 3, z, r, height, top)
  }
  box(back + 5.87, 3, 5.02, 3.61, 4.05, 2.22)
  for (const y of [0.98, 5.02]) {
    for (const x of [4.25, 5.9, 7.5]) box(back + x, y, 7.07, 0.27, 0.25, 2.14)
    box(back + 5.87, y, 6, 3.6, 0.41, 0.22)
  }
  box(back + 5.85, 3, 8.3, 4.35, 4.97, 0.41)
  box(back + 5.85, 3, 8.59, 3.85, 4.39, 0.18)
  for (let j = 0; j < 9; j++) box(back - 8.38, 1.39 + 0.4 * j, 2.32, 2.82, 0.14, 0.18, { turn: aroundY(-1.09) })
  return build()
}

const BUILDERS: Record<Monument, () => Solid> = { pyramid, temple, castle, locomotive }

export function buildMonument(name: Monument): Solid {
  return BUILDERS[name]()
}
