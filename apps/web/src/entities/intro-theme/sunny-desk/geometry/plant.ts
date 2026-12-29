// Растение в светлом горшке за столом: побеги, отдельные изогнутые листья и тень, которую они бросают друг на друга
import type { Vector } from '../motion'
import { MATERIAL, STRIDE, type MeshBuilder } from './mesh'

type Leaf = { center: Vector; start: number; end: number; radius: number }
type Shoot = [x: number, height: number, z: number, arc: number, leaves: number]

const { PI, sin, cos, hypot, abs, sign, min, max, floor, atan, atan2 } = Math

const SHOOTS: Shoot[] = [
  [-5, 22, -1, 1.4, 4], [2, 24, -2, 0.7, 4], [1, 21, 3, 1.3, 4],
  [-10, 16, -1, 3.6, 3], [9, 18, -4, 2.3, 4], [-4, 15, -9, 3, 3],
  [13, 13, 1, 4.1, 3], [-9, 12, 5, 2.9, 3], [7, 14, 7, 4, 3],
  [-4, 17, 6, 1.9, 3], [4, 12, -9, 3.6, 3], [-12, 6.7, -2, 2.7, 3],
  [16, -1.3, 6, 8.3, 5], [2, -0.8, 11, 6.5, 5],
  [-1, 25, 2, 1.4, 3], [6, 20, 1, 2.9, 3], [11, 7.2, 5, 2.6, 3], [-6, 20, 1, 2.4, 3],
]
// Какой из четырёх листьев картинки достаётся очередному листу
const LEAF_TILES = [0, 3, 0, 1, 3, 2, 0, 3, 1]
// Верх листа начинается с десятой доли картинки
const LEAF_NOTCH = 0.11
// Побеги тёмные, как клавиши, а черешки гладкие, как мышка: так они выглядят в утверждённой сцене
const STEM_MATERIAL = MATERIAL.firstKey + 7
const TOWARDS_SUN: Vector = [0.46, 0.63, -0.626]

export function buildPlant({ vertices, grid, plate, revolve, tube }: MeshBuilder) {
  const canopy: Leaf[] = []

  revolve([[0, -72], [8, -72], [8, -2], [12, -2], [12, 0], [0, 0]], 0xd9a474)
  const potStart = vertices.length
  const sides = Array.from({ length: 9 }, (_, i): [number, number] => [8.6 + i / 8, 1.9 + 1.6 * i])
  revolve([[0, 0], [7.2, 0], [7.9, 0.45], ...sides, [9.5, 15.2], [9.05, 15.4], [8.6, 15.1], [8.6, 14], [0, 13.9]], 0xfff1d8, MATERIAL.pot)
  const potEnd = vertices.length
  plate([0, 14.3, 0], { width: 17.35, depth: 17.35, radius: 8.675, rgb: 0x48311f })

  // Лист сгибается к кончику, а длина вдоль жилки не меняется
  function leaf([x, y, z]: Vector, angle: number, size: number, pitch: number, seed: number) {
    const dx = cos(angle)
    const dz = sin(angle)
    const bend = 1.1 + 0.34 * cos(seed * 4.2)
    const roll = 0.52 * sin(seed * 5.18) + 0.23 * cos(seed * 2.45)
    const width = size * (0.9 + 0.12 * sin(seed * 2.71))
    const tile = LEAF_TILES[seed % LEAF_TILES.length]!
    const start = vertices.length
    let center: Vector = [x, y, z]
    grid(10, 12, 0xffffff, MATERIAL.leaf, (u, v) => {
      const t = v - LEAF_NOTCH
      const slope = pitch - t * bend
      const forward = (size * (sin(pitch) - sin(slope))) / bend
      const height = (size * (cos(slope) - cos(pitch))) / bend
      const side = width * (u - 0.5)
      const twist = roll + t * 0.53 * cos(seed)
      const fold = -0.22 * abs(side) - (0.24 * side * side) / width
      const lateral = side * cos(twist) - fold * sin(twist)
      const lift = side * sin(twist) + fold * cos(twist)
      const reach = forward - lift * sin(slope)
      const crossSlope = twist - atan(0.22 * sign(side) + (0.48 * side) / width)
      const nx = -sin(slope) * cos(crossSlope)
      const nz = -sin(crossSlope)
      const point: Vector = [x + dx * reach - dz * lateral, y + height + lift * cos(slope), z + dz * reach + dx * lateral]
      if (u === 0.5 && v === 0.5) center = point
      return [point, [dx * nx - dz * nz, cos(slope) * cos(crossSlope), dz * nx + dx * nz], u + (tile % 2), v + floor(tile / 2)]
    })
    canopy.push({ center, start, end: vertices.length, radius: 0.38 * size })
  }

  function shoot([x, height, z, arc, count]: Shoot, i: number) {
    const angle = atan2(z, x)
    const root = 1.4 + sin(i * 2.1)
    const isRunner = height < 0
    const stem = (t: number): Vector => {
      const curve = t * (0.66 + 0.34 * t)
      const sway = 0.71 * sin(t * PI) * sin(1.7 * i)
      return [
        root * cos(angle) + x * curve - sway * sin(angle),
        14.15 + height * t + arc * sin(PI * t),
        root * sin(angle) + z * curve + sway * cos(angle),
      ]
    }
    tube(stem, (t) => 0.237 - 0.091 * t, { rgb: 0x75802b, material: STEM_MATERIAL, steps: 6 })
    for (let k = 0; k < count; k++) {
      const seed = i * 7 + k
      const [a, b, c] = stem(1 - (k * (isRunner ? 0.56 : 0.62)) / (count - 1))
      const heading = angle + (k === 0 ? 0 : k % 2 ? 1.29 : -1.16) + 0.29 * sin(2.84 * seed)
      const radius = (isRunner ? 1.55 : 3.17) + 0.83 * cos(4.41 * seed)
      const rise = isRunner ? -0.68 + 0.57 * sin(seed) : 2.42 + 1.36 * sin(seed * 4.96)
      const incline = (height - PI * arc) / (1.34 * hypot(x, z))
      const curve = k === 0 ? max(-0.55, min(0.43, (incline * radius - rise) / PI)) : 0.39
      const stalk = (u: number): Vector => [
        a + radius * u * cos(heading),
        b + rise * u + curve * sin(PI * u),
        c + radius * u * sin(heading),
      ]
      tube(stalk, (u) => 0.178 - 0.041 * u, { rgb: 0x819033, material: MATERIAL.mouse, steps: 6 })
      const size = isRunner ? 5.2 + k * 0.41 + 0.4 * cos(seed) : 9.67 + 1.55 * cos(2.1 * seed)
      const pitch = (isRunner ? -0.61 : -0.58 + 0.024 * (b - 14)) + 0.26 * sin(seed * 3.89)
      const turn = isRunner && !k ? 0.68 : 0.26 * cos(seed * 2.47)
      leaf(stalk(1), heading + turn, size, pitch, seed)
    }
  }

  // Сколько солнца доходит до вершины сквозь соседние листья. Растение неподвижно, поэтому считается один раз
  function sunAt(k: number, own: number): number {
    let sun = 1
    for (const { center, radius: size, start } of canopy) {
      if (start === own) continue
      const dx = center[0] - vertices[k]!
      const dy = center[1] - vertices[k + 1]!
      const dz = center[2] - vertices[k + 2]!
      const depth = TOWARDS_SUN[0] * dx + TOWARDS_SUN[1] * dy + TOWARDS_SUN[2] * dz
      if (depth <= 0) continue
      const radius = size + 0.074 * depth
      const overlap = max(0, 1 - (dx * dx + dy * dy + dz * dz - depth * depth) / (radius * radius))
      sun *= 1 - 0.68 * overlap * min(1, depth * 0.5)
    }
    return sun
  }

  SHOOTS.forEach(shoot)
  // Цвет листа берётся из картинки, поэтому в красный канал записано солнце. У горшка темнеет свой цвет
  for (const { start, end } of canopy) {
    for (let k = start; k < end; k += STRIDE) vertices[k + 6] = sunAt(k, start)
  }
  for (let k = potStart; k < potEnd; k += STRIDE) {
    const sun = sunAt(k, potStart)
    for (let channel = 6; channel < 9; channel++) vertices[k + channel]! *= 0.83 + 0.17 * sun
  }
}
