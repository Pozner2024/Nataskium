import { TAU, type Vector } from '../math'
import { MATERIAL, type Mesh } from './mesh'
import { STEEL } from './palette'

type PathPoint = [offset: number, y: number, angle: number, radius: number, color: number]

const { PI, cos, sin } = Math
const OAKS = [0xe3b583, 0xe9bb88, 0xe5b682, 0xe7be91, 0xdfb07b]
const FEET = 0x5d5651
const FRAME_EDGES = 10

export function createDesks({ quad, triangle, box }: Mesh) {
  // Скруглённая кромка — часть столешницы: блик идёт по углам без разрыва
  function top(x: number, y: number, z: number, w: number, d: number, h: number, tone: number, radius = 0.052) {
    const edge = 0.007
    const profile = [[edge, 0], [0.002, edge * 0.29], [0, edge], [0, h - edge], [0.002, h - edge * 0.29], [edge, h]] as const
    const points: Vector[][] = []
    for (let i = 0; i < 4; i++) {
      const ox = x + (i === 0 || i === 3 ? 1 : -1) * (w * 0.5 - radius)
      const oz = z + (i < 2 ? 1 : -1) * (d * 0.5 - radius)
      for (let j = 0; j <= 5; j++) {
        const phi = (i + j / 5) * PI * 0.5
        points.push(profile.map(([r, a]): Vector => [ox + (radius - r) * cos(phi), y - a, oz + (radius - r) * sin(phi)]))
      }
    }
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!
      triangle([x, y, z], a[0]!, b[0]!, tone, MATERIAL.tabletop)
      triangle([x, y - h, z], b.at(-1)!, a.at(-1)!, 0xa67549, MATERIAL.tabletop)
      for (let j = 0; j < profile.length - 1; j++) quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!, tone, MATERIAL.tabletop)
    })
  }

  const span = 0.249

  function framePath(): PathPoint[] {
    const bend = 0.09
    const level = 0.709
    const side = (sign: number): PathPoint[] => {
      const a = (sign * PI) / 2
      return [
        [span * sign, 0.011, a, 0.021, FEET], [span * sign, 0.033, a, 0.023, FEET],
        [span * sign, 0.045, a, 0.023, FEET], [span * sign, 0.048, a, 0.021, STEEL],
        [span * sign, 0.054, a, 0.021, STEEL], [span * sign, 0.057, a, 0.022, STEEL],
      ]
    }
    const path = side(-1)
    for (const s of [-1, 1]) {
      for (let j = 0; j <= 6; j++) {
        const a = (j / 6 + (s - 1) * 0.5) * PI * 0.5
        path.push([(span - bend) * s + bend * sin(a), level - bend * (1 - cos(a)), a, 0.022, STEEL])
      }
    }
    return [...path, ...side(1).reverse()]
  }

  function frame(x: number, z: number) {
    const path = framePath()
    const ring = ([offset, y, t, r]: PathPoint, i: number): Vector => {
      const a = (TAU * i) / FRAME_EDGES
      return [x + r * cos(a), y + r * cos(t) * sin(a), z + offset + r * sin(t) * sin(a)]
    }
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1]!
      const b = path[j]!
      for (let i = 0; i < FRAME_EDGES; i++) quad(ring(a, i), ring(a, i + 1), ring(b, i + 1), ring(b, i), a[4], MATERIAL.metal)
    }
    for (const s of [-1, 1]) {
      box(x, 0.739, z + 0.13 * s, 0.074, 0.025, 0.065, STEEL, MATERIAL.metal)
      box(x, 0.006, z + span * s, 0.036, 0.012, 0.036, FEET, MATERIAL.metal)
    }
  }

  function desk(x: number, z: number, row: number) {
    top(x, 0.795, z, 2.21, 0.65, 0.046, OAKS[(row + (x < 0 ? 2 : 0)) % OAKS.length]!)
    for (const s of [-1, 1]) {
      frame(x + 0.995 * s, z)
      box(x + 0.927 * s, 0.70, z, 0.023, 0.09, 0.499, 0xc89059, MATERIAL.wood)
      box(x, 0.725, z + 0.225 * s, 1.98, 0.039, 0.037, STEEL, MATERIAL.metal)
    }
    // Две неглубокие полки под столешницей
    box(x, 0.674, z + 0.221, 1.844, 0.058, 0.027, 0xb48455, MATERIAL.wood)
    box(x, 0.693, z, 0.023, 0.087, 0.475, 0xaf7541, MATERIAL.wood)
    box(x, 0.652, z, 1.869, 0.017, 0.493, 0xc8945b, MATERIAL.wood)
    box(x, 0.654, z - 0.246, 1.86, 0.016, 0.005, 0xe2b07c, MATERIAL.wood)
  }

  function laptop() {
    box(-1.17, 0.878, 7.53, 0.506, 0.011, 0.293, 0x98938a, MATERIAL.metal)
    box(-1.17, 0.884, 7.41, 0.462, 0.009, 0.023, 0x56514d, MATERIAL.metal)
    const lid = (u: number, v: number, t: number): Vector => [-1.17 + u, 0.887 + v + 0.16 * t, 7.41 - 0.16 * v + t]
    for (const s of [-1, 1]) {
      const a = 0.006 * s
      const b = 0.251 * s
      quad(lid(-0.251, 0, a), lid(0.251, 0, a), lid(0.251, 0.333, a), lid(-0.251, 0.333, a), s < 0 ? 0x988b7e : 0x34322f, MATERIAL.metal)
      quad(lid(b, 0, -0.006), lid(b, 0, 0.006), lid(b, 0.333, 0.006), lid(b, 0.333, -0.006), 0xd6c6b7, MATERIAL.metal)
    }
    quad(lid(-0.251, 0.333, -0.006), lid(0.251, 0.333, -0.006), lid(0.251, 0.333, 0.006), lid(-0.251, 0.333, 0.006), 0xd6c6b7, MATERIAL.metal)
  }

  function teachersDesk() {
    const x = -1.4
    const z = 7.45
    top(x, 0.8725, z, 1.88, 0.84, 0.061, 0xdeaf7b, 0.039)
    box(x, 0.798, z, 1.835, 0.027, 0.79, 0xb27b43, MATERIAL.wood)
    box(x, 0.593, z - 0.32, 1.684, 0.39, 0.042, 0xd19c63, MATERIAL.crosswiseWood)
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) {
        box(x + s * 0.855, 0.426, z + k * 0.339, 0.068, 0.756, 0.069, 0xdaaa73, MATERIAL.crosswiseWood)
        box(x + s * 0.855, 0.037, z + k * 0.339, 0.069, 0.056, 0.07, 0xa77b4b, MATERIAL.brass)
        box(x + s * 0.855, 0.006, z + k * 0.339, 0.060, 0.012, 0.059, 0x443329)
      }
      box(x + s * 0.846, 0.59, z, 0.055, 0.399, 0.675, 0xd6a169, MATERIAL.crosswiseWood)
      box(x + s * 0.784, 0.59, z - 0.347, 0.026, 0.325, 0.013, 0xe5b67c, MATERIAL.crosswiseWood)
    }
    for (const y of [0.431, 0.749]) box(x, y, z - 0.347, 1.59, 0.024, 0.013, 0xe2b57f, MATERIAL.wood)
    box(x, 0.392, z - 0.323, 1.66, 0.018, 0.062, 0xb9804e, MATERIAL.wood)
    box(x, 0.374, z - 0.321, 1.68, 0.016, 0.059, 0xe1b182, MATERIAL.wood)
    laptop()
  }

  return { desk, teachersDesk }
}
