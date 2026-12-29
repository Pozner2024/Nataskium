// Мышка, стопка книг, подставка и чашка
import { motion, type Vector } from '../motion'
import { MATERIAL, type MeshBuilder } from './mesh'

const { PI, sin, cos, hypot, abs, sign, exp } = Math
const TAU = PI * 2
const DERIVATIVE_STEP = 0.0001
const CREAM = 0xfff0d7
const BINDINGS = [0xd4c4ae, 0x706157, 0xeee0ca]
const PAGE_SHADES = [0xfff3d9, 0xf5ebd6, 0xffefd0]
const PAGE_SECTIONS = 12
const BOARD = 0.22
// Выпуклые бинты на корешке, доли его длины от середины
const BANDS = [-0.409, -0.284, 0.284, 0.409]
const TOP_BOOK = 2

const signedPower = (x: number, power: number) => sign(x) * abs(x) ** power

// Поперечное сечение мышки меняется вдоль ладони
function mousePoint(a: number, b: number): Vector {
  const along = signedPower(sin(b), 0.8)
  const width = 3.36 * signedPower(cos(b), 0.8) * (1 - 0.095 * along)
  const crown = signedPower(cos(b), 1.05) * (1 + 0.31 * along)
  return [
    width * signedPower(cos(a), 0.83),
    0.73 + 0.29 * crown + (sin(a) > 0 ? 2.36 * crown : -0.9) * signedPower(abs(sin(a)), 0.8),
    5.58 * along,
  ]
}

const between = (to: Vector, from: Vector): Vector => [to[0] - from[0], to[1] - from[1], to[2] - from[2]]

export function buildMouse({ grid, slab }: MeshBuilder) {
  grid(64, 58, 0xfffcf4, MATERIAL.mouse, (u, v) => {
    const a = TAU * u
    const b = PI * (v - 0.5)
    const point = mousePoint(a, b)
    const across = between(mousePoint(a + DERIVATIVE_STEP, b), mousePoint(a - DERIVATIVE_STEP, b))
    const along = between(mousePoint(a, b + DERIVATIVE_STEP), mousePoint(a, b - DERIVATIVE_STEP))
    const normal: Vector = [
      across[2] * along[1] - across[1] * along[2],
      across[0] * along[2] - across[2] * along[0],
      across[1] * along[0] - across[0] * along[1],
    ]
    const length = hypot(...normal) || 1
    return [point, [normal[0] / length, normal[1] / length, normal[2] / length], v, point[1]]
  })
  slab([0, 0.31, 0], { size: [6.08, 0.61, 10.4], radius: 2.95, bevel: 0.28, rgb: 0x817469, material: MATERIAL.metal })
}

export function buildBook({ grid, slab, plate }: MeshBuilder, index: number) {
  const [width, height, depth] = motion.bookSizes[index]!
  const cloth = BINDINGS[index]!
  const radius = height / 2
  const spineZ = -depth / 2 + 0.63
  const blockHeight = height - BOARD * 2
  // Тетради чуть утоплены к середине обреза
  for (let section = 0; section < PAGE_SECTIONS; section++) {
    const v = (section + 0.5) / PAGE_SECTIONS
    const inset = 0.18 * sin(v * PI) + 0.028 * sin(section * 9)
    slab([0, BOARD + v * blockHeight, 0.12 - inset * 0.5], {
      size: [width - 0.55, blockHeight / PAGE_SECTIONS, depth - 0.91 - inset],
      radius: 0.11, bevel: 0.015, rgb: PAGE_SHADES[section % PAGE_SHADES.length]!, material: MATERIAL.pages, steps: 3,
    })
  }
  for (const y of [BOARD / 2, height - BOARD / 2]) {
    slab([0, y, 0.27], { size: [width, BOARD, depth - 0.54], radius: 0.17, bevel: 0.082, rgb: cloth, material: MATERIAL.cloth })
  }
  const relief = (u: number) => BANDS.reduce((sum, band) => sum + 0.065 * exp(-(((u - 0.5 - band) * 98) ** 2)), 0)
  grid(128, 18, cloth, MATERIAL.firstSpine + index, (u, v) => {
    const a = PI * v
    const r = 0.68 + relief(u)
    const tilt = (relief(u + 0.002) - relief(u - 0.002)) / (0.004 * width)
    return [[(u - 0.5) * (width - 0.07), radius - radius * cos(a), spineZ - r * sin(a)], [-tilt, (-cos(a) * r) / radius, -sin(a)], u, 1 - v]
  })
  for (const side of [-1, 1]) {
    grid(1, 20, cloth, MATERIAL.cloth, (u, v) => {
      const a = PI * v
      return [[side * (width / 2 - 0.035), radius - radius * cos(a), spineZ - u * 0.68 * sin(a)], [side, 0, 0]]
    })
  }
  plate([0, height + 0.016, 0.27], { width: width - 0.19, depth: depth - 0.73, radius: 0.13, rgb: cloth, material: MATERIAL.cover })
  if (index !== TOP_BOOK) return
  // Ленточка-закладка с вырезом на конце
  grid(2, 15, 0x634a34, MATERIAL.ribbon, (u, v) => {
    const s = Math.max(0, v - 0.26)
    const notch = v === 1 && u === 0.5 ? 0.38 : 0
    return [[width / 2 - 0.65 + 2.25 * v - notch, 1.42 - 0.9 * s * s, 0.96 * u + 2.3 - 0.64 * v], [0.81 * s, 1, 0]]
  })
}

export function buildCoaster({ revolve }: MeshBuilder) {
  revolve([[0, 0], [5.36, 0], [5.49, 0.08], [5.49, 0.41], [5.38, 0.49], [0, 0.49]], 0xb57740, MATERIAL.cork)
}

export function buildMug({ revolve, tube, plate }: MeshBuilder) {
  revolve([
    [0, 0.5], [3.23, 0.5], [3.46, 0.57], [3.75, 0.83], [3.93, 1.14], [4.13, 1.8],
    [4.23, 2.55], [4.31, 7.88], [4.32, 8.8], [4.29, 8.97], [4.22, 9.05], [4.1, 9.05],
    [4.025, 8.98], [4.005, 8.82], [3.94, 3.4], [3.85, 1.8], [0, 1.8],
  ], CREAM, MATERIAL.cup)
  tube(
    (u) => [-3.97 - 3.04 * sin(PI * u), 4.87 + 2.68 * cos(PI * u), 0],
    (u) => 0.535 + 0.19 * abs(2 * u - 1) ** 6,
    { rgb: CREAM, material: MATERIAL.handle, steps: 52, segments: 18 },
  )
  plate([0, 8.16, 0], { width: 8.04, depth: 8.04, radius: 4.02, rgb: 0x9b4720, material: MATERIAL.coffee, steps: 24 })
}
