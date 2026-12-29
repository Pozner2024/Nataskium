// Сирень в стеклянной вазе на столе учителя: стебли расходятся в воде и сходятся в горлышке
import type { Vector } from '../math'
import { addCeramic } from './ceramic'
import { MATERIAL } from './mesh'
import { add, along, cross, LEAF_STEPS, type Plants, polar, unit } from './plants'

const { PI, cos, min, sin } = Math
const X = -2.04
const Z = 7.42
const GREENS = [0x3a562a, 0x4d6937, 0x567743, 0x6a8249, 0x3b6535]
const LILACS = [
  [0x80538c, 0xa57bb3, 0xbb91c5, 0xc8a5d7, 0xe4c6e7],
  [0x654075, 0x8a5fa2, 0xa278b8, 0xb797ce, 0xccb0df],
  [0x9b729f, 0xb78fbd, 0xd2b0d7, 0xe1c7e4, 0xf0ddeb],
]
const LEAF_WIDTHS = [0, 0.84, 1, 0.90, 0.60, 0.27, 0]
const FLOWERS = 152
const VASE = [
  [0.064, 0.873], [0.076, 0.879], [0.080, 0.89], [0.086, 0.908], [0.095, 0.945], [0.097, 0.988], [0.089, 1.025], [0.071, 1.055],
  [0.056, 1.079], [0.055, 1.093], [0.061, 1.102], [0.061, 1.107], [0.058, 1.110], [0.054, 1.107], [0.053, 1.102],
] as const
const WATER = [[0.095, 0.985], [0.087, 0.982], [0, 0.982]] as const

export function addLilac(plants: Plants) {
  const { quad, finishGroup, random, between, pick, branch, veinedLeaf } = plants

  // Лист сердцевидный: широкий у черешка, сужается к кончику
  function leaf(root: Vector, angle: number, rise: number, length: number, tone: number) {
    const axis = unit(polar(angle, rise))
    const across = unit(polar(angle + PI / 2, between(-0.45, 0.45)))
    veinedLeaf((i, side) => {
      const t = i / LEAF_STEPS
      const width = LEAF_WIDTHS[i]!
      const p = add(add(root, axis, length * t), across, side * length * 0.39 * width)
      p[1] += length * (0.11 * sin(PI * t) - side * side * 0.065 * width)
      return p
    }, tone, MATERIAL.lilacLeaf)
  }

  function panicle(base: Vector, axis: Vector, span: number, swatch: number[]) {
    const u = unit(cross(axis, [0, 0, 1]))
    const v = cross(axis, u)
    const around = (t: number) => add([u[0] * cos(t), u[1] * cos(t), u[2] * cos(t)], v, sin(t))
    branch(base, add(base, axis, span), 0.005, 0.0015, 0x837244, 5)
    for (let i = 0; i < FLOWERS; i++) {
      const f = (i + 0.01) / FLOWERS
      const t = i * 2.39996 + between(-0.45, 0.45)
      const r = span * (0.040 + 0.35 * Math.pow(1 - f, 0.65)) * between(0.66, 1.10) * (0.86 + 0.14 * sin(3 * t + f * 15))
      const flower = add(add(base, axis, span * f), around(t), r)
      const size = between(0.0100, 0.0170) * (1 - 0.37 * f * f)
      const horizontal = around(t + PI / 2)
      const vertical = unit(add(axis, around(t), -f * 0.56 + between(-0.75, 0.75)))
      const point = (a: number, b: number) => add(add(flower, horizontal, a * size), vertical, b * size)
      const shade = min(4, Math.floor(random() * 3.8 + (1 - f) * 0.68))
      const isBud = f > 0.71 && i % 3 !== 0
      quad(point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), swatch[isBud ? min(2, shade) : shade]!, isBud ? MATERIAL.lilacBud : MATERIAL.lilac)
    }
  }

  function stem(i: number) {
    const heading = 2.4 * i - 0.7
    const bottom = add([X, 0.899, Z], polar(heading), between(-0.057, -0.021))
    const neck = add([X, 1.089, Z], polar(heading + 0.23), between(0.011, 0.040))
    const span = between(0.17, 0.245)
    const extent = i < 4 ? between(0.18, 0.28) : i < 9 ? between(0.10, 0.19) : between(0.02, 0.10)
    const head = add([X, 1.49 - extent * 0.83 + between(-0.1, 0.04), Z], polar(heading), extent)
    branch(bottom, neck, 0.0043, 0.0033, pick(GREENS))
    branch(neck, head, 0.0033, 0.0027, 0x6d7734)
    for (let j = 0; j < 5; j++) {
      const root = along(neck, head, between(0.23, 0.93))
      const theta = heading + between(-1.39, 1.39)
      const length = between(0.062, 0.119)
      const start = add(root, polar(theta, 0.55), 0.033)
      branch(root, start, 0.002, 0.0016, 0x6e8136, 4)
      leaf(start, theta, between(-0.67, 0.74), length * 1.12, pick(GREENS))
    }
    const axis = unit(polar(heading + between(-0.41, 0.41), 0.21 + (0.28 - extent) * 7))
    panicle(head, axis, span, LILACS[(i * 5 + Math.floor(i / 3)) % 3]!)
  }

  for (let i = 0; i < 13; i++) stem(i)
  finishGroup('flowers')
  addCeramic(plants, X, Z, VASE, 0xc0d4ca, MATERIAL.glass)
  addCeramic(plants, X, Z, WATER, 0xc0d4ca, MATERIAL.glass, 32)
  finishGroup('glass')
}
