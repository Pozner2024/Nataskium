import { createRandom, TAU, type Vector } from '../math'
import type { Book } from './books'
import { MATERIAL, type Mesh } from './mesh'

const { PI, cos, sin } = Math
const WOODS = [0xe0b17b, 0xd4a471, 0xd7ad7c]
const LINEN = [0xe4cfab, 0x92745b, 0xab8760, 0x7d8673, 0x654333, 0x4c6071, 0x7a4443, 0xe9dabc]
// Корешки на materials: левый, верхний, правый и нижний край в точках четверти 800×800
const PRINT_SCALE = 1600
const PRINTS = [
  [31, 39, 62, 249], [66, 32, 118, 249], [124, 23, 176, 249], [181, 37, 224, 249], [257, 48, 291, 249],
  [296, 11, 358, 249], [365, 46, 412, 249], [445, 43, 502, 249], [510, 27, 565, 249], [571, 26, 612, 249],
  [619, 20, 682, 249], [706, 28, 749, 249], [43, 278, 98, 503], [130, 289, 173, 503], [181, 279, 212, 503],
  [219, 288, 273, 503], [281, 308, 336, 503], [343, 296, 395, 503], [402, 295, 466, 503], [522, 292, 570, 503],
  [668, 285, 718, 503], [174, 537, 230, 777], [237, 539, 313, 777], [322, 556, 372, 777], [380, 541, 442, 777],
  [609, 539, 671, 777], [681, 556, 733, 777],
] as const
const SECTIONS = 8
const SECTION_START = -0.24
const SECTION_SPAN = 1.05
const CLOCK_SEGMENTS = 80

export function addLibrary({ box, quad, finishGroup }: Mesh, book: Book) {
  const random = createRandom(15321)

  function volume(x: number, y: number, z: number, w: number, h: number, lean: number, isPrinted: boolean) {
    const cloth = LINEN[Math.floor(random() * LINEN.length)]!
    const depth = h * 0.64
    const front = (s: number, t: number): Vector => [x, y + t * h, z + w * s + lean * t]
    const end = (s: number, t: number): Vector => [x + depth, y + t * h, z + w * s + lean * t]
    const a = front(0, 0)
    const b = front(1, 0)
    const c = front(0, 1)
    const d = front(1, 1)
    if (isPrinted) {
      const [u, v, right, bottom] = PRINTS[Math.floor(random() * PRINTS.length)]!
      quad(d, c, a, b, cloth, MATERIAL.spine, (right - u) / PRINT_SCALE, (bottom - v) / PRINT_SCALE, 0.5 + u / PRINT_SCALE, 0.5 + v / PRINT_SCALE)
    } else {
      quad(d, c, a, b, cloth, MATERIAL.plainSpine)
    }
    quad(a, c, end(0, 1), end(0, 0), cloth, MATERIAL.cloth)
    quad(b, d, end(1, 1), end(1, 0), cloth, MATERIAL.cloth)
    quad(c, d, end(1, 1), end(0, 1), 0xd3be9c, MATERIAL.pageEdge)
  }

  function shelf(section: number, level: number) {
    const start = SECTION_START + section * SECTION_SPAN + 0.028
    const y = 0.39 * level + 0.0185
    const hasStack = (section + 2 * level) % 5 === 0
    const stop = start + SECTION_SPAN - 0.055 - (hasStack ? 0.324 : 0.03 * random())
    let z = start
    while (z < stop - 0.035) {
      const w = Math.min(stop - z, 0.026 + 0.041 * random())
      const h = 0.231 + 0.111 * random()
      const lean = z + w + 0.073 > stop && z + w + 0.026 < stop ? 0.025 : 0
      volume(3.074 + 0.092 * random(), y, z, w, h, lean, random() < 0.42)
      z += w + 0.001 + lean
    }
    if (!hasStack) return
    for (let n = 0; n < 3 + level; n++) {
      book(3.24, y + n * 0.031, start + 0.835, (n + section) % 4, PI * 0.5 + 0.09 * sin(n * 6.8), 0.031, 0.9)
    }
  }

  function clock() {
    const point = (angle: number, r: number, x: number): Vector => [x, 2.54 + r * cos(angle), 1.69 - r * sin(angle)]
    const middle = point(0, 0, 3.54)
    for (let j = 0; j < CLOCK_SEGMENTS; j++) {
      const a = (j * TAU) / CLOCK_SEGMENTS
      const b = ((j + 1) * TAU) / CLOCK_SEGMENTS
      quad(middle, point(a, 0.31, 3.54), point(b, 0.31, 3.54), middle, 0xf5ecd5, MATERIAL.clock)
      quad(point(a, 0.331, 3.532), point(b, 0.331, 3.532), point(b, 0.331, 3.60), point(a, 0.331, 3.60), 0x926735, MATERIAL.brass)
      quad(point(a, 0.307, 3.53), point(b, 0.307, 3.53), point(b, 0.331, 3.53), point(a, 0.331, 3.53), 0xad834f, MATERIAL.brass)
    }
  }

  box(3.553, 0.61, 3.96, 0.065, 1.21, 8.448, 0x634934, MATERIAL.crosswiseWood)
  for (let i = 0; i < 4; i++) box(3.32, i * 0.39, 3.96, 0.54, 0.037, 8.473, WOODS[i % 3]!, MATERIAL.wood)
  for (let j = 0; j <= SECTIONS; j++) box(3.32, 0.585, SECTION_START + j * SECTION_SPAN, 0.515, 1.17, 0.041, WOODS[j % 3]!, MATERIAL.crosswiseWood)
  box(3.303, 1.195, 3.96, 0.56, 0.018, 8.495, 0xe1b078, MATERIAL.wood)
  finishGroup()
  for (let section = 0; section < SECTIONS; section++) {
    for (let level = 0; level < 3; level++) shelf(section, level)
    finishGroup()
  }
  for (const z of [1.73, 5.51]) {
    for (let i = 0; i < 4; i++) book(3.29, 1.204 + i * 0.031, z, (i + 2) % 4, 0.18 * sin(i + z))
  }
  finishGroup()
  clock()
  finishGroup()
}
