// Кристаллы квасцов: пересечение полупространств. Восемь граней октаэдра на чуть разном удалении от центра,
// у части — крошечные грани куба на вершинах. Единица — сантиметр, z вверх
import { GROWN, smooth } from './timing'

export type Vec = [number, number, number]
export type Crystal = { at: [number, number]; radius: number; from: number; vertices: Float32Array; face: { centre: Vec; normal: Vec; inner: number } }
export const FLOOR = 0.3
// Позиция, нормаль грани, расстояние до ребра
export const CRYSTAL_STRIDE = 7

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const sum = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const scaled = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
const unit = (a: Vec): Vec => scaled(a, 1 / Math.hypot(...a))

function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

function turned([x, y, z]: Vec, [a, b, c]: Vec): Vec {
  ;[y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
  ;[x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)]
  return [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c), z]
}

// Вершина октаэдра на расстоянии 1; начало координат — точка на дне чашки, от неё кристалл и растёт
function build(seed: number, angles: Vec, cut: number, spread: number): Pick<Crystal, 'vertices' | 'face'> {
  const random = createRandom(seed)
  const planes: { n: Vec; d: number }[] = []
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    planes.push({ n: turned(unit([x, y, z]), angles), d: (1 + (random() * 2 - 1) * spread) / Math.sqrt(3) })
  }
  for (const axis of [0, 1, 2]) for (const sign of [1, -1]) {
    const n: Vec = [0, 0, 0]
    n[axis] = sign
    if (random() < 0.5) planes.push({ n: turned(n, angles), d: 0.88 + random() * 0.08 })
  }
  planes.push({ n: [0, 0, -1], d: cut })

  const corners: Vec[] = []
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) for (let k = j + 1; k < planes.length; k++) {
    const [a, b, c] = [planes[i]!, planes[j]!, planes[k]!]
    const determinant = dot(a.n, cross(b.n, c.n))
    if (Math.abs(determinant) < 1e-6) continue
    const p = scaled(sum(sum(scaled(cross(b.n, c.n), a.d), cross(c.n, a.n), b.d), cross(a.n, b.n), c.d), 1 / determinant)
    if (planes.every(({ n, d }) => dot(p, n) <= d + 1e-6) && corners.every((q) => Math.hypot(...sum(p, q, -1)) > 1e-5)) corners.push(p)
  }

  const data: number[] = []
  let face: Crystal['face'] | undefined
  for (const { n, d } of planes) {
    const ring = corners.filter((p) => Math.abs(dot(p, n) - d) < 1e-5)
    if (ring.length < 3) continue
    const centre = scaled(ring.reduce((all, p) => sum(all, p), [0, 0, 0] as Vec), 1 / ring.length)
    const u = unit(sum(ring[0]!, centre, -1))
    const v = cross(n, u)
    const angle = (p: Vec) => Math.atan2(dot(sum(p, centre, -1), v), dot(sum(p, centre, -1), u))
    ring.sort((p, q) => angle(p) - angle(q))
    let inner = Infinity
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]!
      const side = unit(sum(q, p, -1))
      const away = sum(centre, p, -1)
      const distance = Math.hypot(...sum(away, side, -dot(away, side)))
      inner = Math.min(inner, distance)
      data.push(...centre, ...n, distance, ...p, ...n, 0, ...q, ...n, 0)
    })
    // Сквозь эту грань камера уходит к заданию: смотрит на зрителя и вверх
    if (n[1] < -0.3 && n[2] > 0.2 && (!face || inner > face.inner)) face = { centre: [centre[0], centre[1], centre[2] + cut], normal: n, inner }
  }
  for (let i = 0; i < data.length; i += CRYSTAL_STRIDE) data[i + 2]! += cut
  return { vertices: new Float32Array(data), face: face ?? { centre: [0, 0, cut], normal: [0, -1, 0], inner: 0.3 } }
}

// x, y, расстояние до вершины, наклон и поворот в градусах, где дно срезает кристалл, начало роста
const PLACES: [number, number, number, Vec, number, number][] = [
  [1.9, -0.5, 1.95, [5, -4, 24], 0.72, 1.85], [-2.9, -1.6, 1.25, [-9, 7, 52], 0.8, 1.95], [5.9, -1.3, 0.95, [13, 6, 10], 0.82, 2.1],
  [-3.7, 2.7, 0.95, [8, -11, 70], 0.8, 2.2], [-1.2, 5.2, 0.85, [6, 9, 30], 0.82, 2.35], [-0.5, 2.3, 0.6, [-14, 5, 15], 0.8, 2.7],
  [5.8, 3, 0.95, [17, -8, 40], 0.78, 2.3], [-5.9, 1.2, 0.5, [10, 10, 5], 0.8, 2.8], [-6.4, -2.6, 0.55, [-8, 12, 33], 0.8, 2.5],
  [-4.6, -5, 0.62, [12, -9, 61], 0.8, 2.6], [3.4, 5.6, 0.6, [3, 12, 12], 0.8, 2.9], [3.9, 1.9, 0.5, [-9, 14, 81], 0.78, 3.1],
  [-0.9, -4, 0.36, [12, 4, 9], 0.78, 2.9], [0.6, -5.4, 0.22, [2, 9, 44], 0.78, 3.3], [4.3, -4.3, 0.42, [9, 14, 71], 0.78, 2.75], [-1.3, 0.3, 0.36, [4, 14, 20], 0.78, 3.2],
  [-7.3, 0.4, 0.28, [4, 14, 20], 0.78, 3.4], [3.9, -2.4, 0.4, [24, 10, 66], 0.7, 3.2], [0, -1.9, 0.38, [-20, 16, 38], 0.7, 3],
]

export function createCrystals(): Crystal[] {
  return PLACES.map(([x, y, radius, angles, cut, from], i) => ({
    at: [x, y], radius, from, ...build(100 + i, angles.map((a) => (a * Math.PI) / 180) as Vec, cut, radius > 1 ? 0.05 : 0.1),
  }))
}

// Рост замедляется, когда раствор беднеет
export function sizeAt({ radius, from }: Crystal, seconds: number): number {
  const part = Math.min(1, Math.max(0, (seconds - from) / (GROWN - from)))
  return radius * (1 - (1 - part) ** 1.7) * smooth(from, from + 0.2, seconds)
}