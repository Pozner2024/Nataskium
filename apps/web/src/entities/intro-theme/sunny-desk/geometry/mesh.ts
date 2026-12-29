// Сборка сетки: точка, нормаль, цвет, материал и uv — двенадцать чисел на вершину
import type { ItemName, Vector } from '../motion'

export type Group = { name: ItemName; start: number; end: number }
export type Mesh = { vertices: Float32Array; indices: Uint32Array; groups: Group[] }
type Sample = [point: Vector, normal: Vector, u?: number, v?: number]

// Номера читает шейдер (shaders.ts): менять только вместе с ним
export const MATERIAL = {
  paint: 0,
  wood: 1,
  metal: 2,
  lidFrame: 3,
  display: 4,
  mouse: 6,
  pages: 7,
  cloth: 8,
  speaker: 9,
  // Клавиши: номер в атласе — ряд из 16 и место в ряду
  firstKey: 10,
  cover: 108,
  cork: 109,
  cup: 110,
  handle: 111,
  coffee: 112,
  pot: 113,
  leaf: 115,
  firstSpine: 116,
  ribbon: 119,
} as const

export const STRIDE = 12
const TAU = Math.PI * 2
const CORNER_STEPS = 7
const FLAT_CORNER_STEPS = 8
const DERIVATIVE_STEP = 0.0001
const { PI, sin, cos, hypot, floor, min, max } = Math

export function createMesh() {
  const vertices: number[] = []
  const indices: number[] = []
  const groups: Group[] = []

  function finishGroup(name: ItemName) {
    groups.push({ name, start: groups.at(-1)?.end ?? 0, end: indices.length })
  }

  function vertex(point: Vector, normal: Vector, rgb: number, material: number, u: number, v: number) {
    vertices.push(...point, ...normal, (rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, material, u, v)
  }

  function grid(columns: number, rows: number, rgb: number, material: number, sample: (u: number, v: number, i: number, j: number) => Sample) {
    const first = vertices.length / STRIDE
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const [u, v] = [i / columns, j / rows]
        const [point, normal, s = u, t = v] = sample(u, v, i, j)
        vertex(point, normal, rgb, material, s, t)
        if (!i || !j) continue
        const k = first + j * (columns + 1) + i
        indices.push(k - columns - 2, k - 1, k, k - columns - 2, k, k - columns - 1)
      }
    }
  }

  // Точка скруглённого прямоугольника: угол поворота и сдвиг от середины
  function corner(i: number, steps: number, width: number, depth: number, radius: number, reach: number) {
    const quarter = floor(i / steps) % 4
    const angle = ((quarter + (i % steps) / (steps - 1)) * PI) / 2
    return {
      angle,
      dx: (quarter === 0 || quarter === 3 ? 1 : -1) * (width / 2 - radius) + cos(angle) * reach,
      dz: (quarter < 2 ? 1 : -1) * (depth / 2 - radius) + sin(angle) * reach,
    }
  }

  type Plate = { width: number; depth: number; radius: number; rgb: number; material?: number; isFacingDown?: boolean; steps?: number }

  function plate([x, y, z]: Vector, { width, depth, radius, rgb, material = MATERIAL.paint, isFacingDown = false, steps = FLAT_CORNER_STEPS }: Plate) {
    const first = vertices.length / STRIDE
    const normal: Vector = [0, isFacingDown ? -1 : 1, 0]
    vertex([x, y, z], normal, rgb, material, 0.5, 0.5)
    for (let i = 0; i <= 4 * steps; i++) {
      const { dx, dz } = corner(i, steps, width, depth, radius, radius)
      vertex([x + dx, y, z + dz], normal, rgb, material, 0.5 + dx / width, 0.5 + (isFacingDown ? -dz : dz) / depth)
      if (i) indices.push(first, first + i, first + i + 1)
    }
  }

  type Slab = { size: Vector; radius: number; bevel: number; rgb: number; material?: number; steps?: number }

  // Фаска продолжает плоские грани, поэтому край ловит свет окна
  function slab([x, y, z]: Vector, { size: [width, height, depth], radius, bevel, rgb, material = MATERIAL.paint, steps = CORNER_STEPS }: Slab) {
    const b = min(radius * 0.98, height * 0.49, bevel)
    const rings = b > 0 ? [-PI / 2, -PI / 3, -PI / 6, 0, 0, PI / 6, PI / 3, PI / 2] : [0, 0]
    grid(4 * steps, rings.length - 1, rgb, material, (_, v, i, j) => {
      const phi = rings[j]!
      const { angle, dx, dz } = corner(i, steps, width, depth, radius, radius - b + b * cos(phi))
      return [
        [x + dx, y + (v < 0.5 ? -1 : 1) * (height / 2 - b) + b * sin(phi), z + dz],
        [cos(angle) * cos(phi), sin(phi), sin(angle) * cos(phi)],
        dx / width + 0.5,
        1 - v,
      ]
    })
    for (const side of [-1, 1]) {
      plate([x, y + (side * height) / 2, z], {
        width: width - 2 * b, depth: depth - 2 * b, radius: radius - b, rgb, material, isFacingDown: side < 0, steps,
      })
    }
  }

  // Тело вращения по точкам «радиус, высота»
  function revolve(profile: [number, number][], rgb: number, material: number = MATERIAL.paint, count = 80) {
    grid(count, profile.length - 1, rgb, material, (u, _, __, j) => {
      const [radius, y] = profile[j]!
      const below = profile[max(0, j - 1)]!
      const above = profile[min(profile.length - 1, j + 1)]!
      const angle = TAU * (u - 0.5)
      const nx = above[1] - below[1]
      const ny = below[0] - above[0]
      const length = hypot(nx, ny) || 1
      return [[radius * sin(angle), y, -radius * cos(angle)], [(nx * sin(angle)) / length, ny / length, (-nx * cos(angle)) / length], u, y]
    })
  }

  type Tube = { rgb: number; material?: number; steps?: number; segments?: number }

  function tube(path: (u: number) => Vector, radius: (u: number) => number, { rgb, material = MATERIAL.paint, steps = 44, segments = 12 }: Tube) {
    grid(steps, segments, rgb, material, (u, v) => {
      const [x, y, z] = path(u)
      const before = path(u - DERIVATIVE_STEP)
      const after = path(u + DERIVATIVE_STEP)
      const dx = after[0] - before[0]
      const dy = after[1] - before[1]
      const dz = after[2] - before[2]
      const xy = hypot(dx, dy) || 1
      const around = cos(v * TAU) / xy
      const tilt = sin(v * TAU) / hypot(xy, dz)
      const normal: Vector = [dy * around - (dx * dz * tilt) / xy, -dx * around - (dy * dz * tilt) / xy, xy * tilt]
      const r = radius(u)
      return [[x + normal[0] * r, y + normal[1] * r, z + normal[2] * r], normal]
    })
  }

  const finish = (): Mesh => ({ vertices: new Float32Array(vertices), indices: new Uint32Array(indices), groups })

  return { vertices, finishGroup, grid, plate, slab, revolve, tube, finish }
}

export type MeshBuilder = ReturnType<typeof createMesh>
