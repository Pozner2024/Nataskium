// Песочные часы: форма стекла, песок внутри и сетка стекла с металлическим каркасом
import { lathe, type Surface } from './surfaces'
import { smooth } from './timing'

const TAU = Math.PI * 2
export const NECK_Y = 1.65
export const HOURGLASS_HEIGHT = 3.2
export const HOURGLASS_HALF_WIDTH = 1.02
const BULB = 1.24
const NECK_RADIUS = 0.055
const STREAM_RADIUS = 0.024
const PLATE_RADIUS = 0.98
const POST_RADIUS = 0.8
const POSTS = 4
const SEGMENTS = 56

// Радиус стекла на расстоянии от горловины вверх или вниз
function glassRadius(distance: number): number {
  const body = NECK_RADIUS + 0.67 * smooth(0, 0.78, distance) ** 0.9
  const shoulder = Math.max(0, (distance - 0.74) / (BULB - 0.74))
  return body - 0.2 * shoulder * shoulder
}

function glassProfile(from: number, to: number, scale: number, steps: number): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const y = from + ((to - from) * i) / steps
    return [glassRadius(Math.abs(y - NECK_Y)) * scale, y]
  })
}

// Песок в верхней колбе с воронкой и горка в нижней; внутрь колб не заходит
export function hourglassSand(): Surface[] {
  const inside = 0.95
  const level = NECK_Y + 0.72
  const pile = NECK_Y - 0.92
  const radiusAt = (y: number) => glassRadius(Math.abs(y - NECK_Y)) * inside
  return [
    ...lathe([0, 0, 0], [...glassProfile(NECK_Y + 0.01, level, inside, 14), [0.36, level - 0.03], [0.14, level - 0.13], [0, level - 0.2]], { density: 1.4 }),
    ...lathe([0, 0, 0], [
      ...glassProfile(NECK_Y - BULB, pile, inside, 6), [radiusAt(pile) * 0.72, pile + 0.13], [radiusAt(pile) * 0.36, pile + 0.31], [0.05, pile + 0.46], [0, pile + 0.47],
    ], { density: 1.4 }),
  ]
}

// Струя: песчинки в тонком столбе от горловины до горки, падение считает шейдер
export function streamSample(u: number, v: number, out: Float32Array): void {
  const angle = u * TAU
  const radius = STREAM_RADIUS * Math.sqrt(v)
  out.set([Math.cos(angle) * radius, NECK_Y, Math.sin(angle) * radius, Math.cos(angle), 0.2, Math.sin(angle), 1.1])
}
// Высота падения до вершины горки
export const STREAM_FALL = 0.46

export type Mesh = { vertices: Float32Array; indices: Uint16Array }

function buildMesh(profiles: { x: number; z: number; points: readonly (readonly [number, number])[]; segments: number }[]): Mesh {
  const vertices: number[] = []
  const indices: number[] = []
  for (const { x, z, points, segments } of profiles) {
    const first = vertices.length / 6
    points.forEach(([r, y], i) => {
      const [r0, y0] = points[Math.max(0, i - 1)]!
      const [r1, y1] = points[Math.min(points.length - 1, i + 1)]!
      const size = Math.hypot(r1 - r0, y1 - y0) || 1
      for (let s = 0; s <= segments; s++) {
        const angle = (s / segments) * TAU
        const [c, n] = [Math.cos(angle), Math.sin(angle)]
        vertices.push(x + c * r, y, z + n * r, (c * (y1 - y0)) / size, (r0 - r1) / size, (n * (y1 - y0)) / size)
      }
    })
    for (let i = 0; i < points.length - 1; i++) {
      for (let s = 0; s < segments; s++) {
        const a = first + i * (segments + 1) + s
        const b = a + segments + 1
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) }
}

export function glassMesh(): Mesh {
  return buildMesh([{ x: 0, z: 0, points: glassProfile(NECK_Y - BULB, NECK_Y + BULB, 1, 56), segments: SEGMENTS }])
}

// Точёные диски и тонкие стойки. Рёбра профиля удвоены, чтобы фаски оставались чёткими
export function frameMesh(): Mesh {
  const plate = (y: number, flip: boolean) => {
    const turned = [[0, 0], [0.9, 0], [PLATE_RADIUS, 0.02], [PLATE_RADIUS, 0.075], [0.93, 0.095], [0.9, 0.13], [0.74, 0.14], [0.7, 0.17], [0, 0.17]] as const
    const points = turned.flatMap(([r, h]) => [[r, h], [r, h + 0.0001]] as const)
    return { x: 0, z: 0, points: flip ? points.map(([r, h]) => [r, y - h] as const).reverse() : points.map(([r, h]) => [r, y + h] as const), segments: SEGMENTS }
  }
  const top = HOURGLASS_HEIGHT - 0.13
  const post = [[0.045, 0.16], [0.05, 0.24], [0.026, 0.3], [0.022, 0.9], [0.034, 0.96], [0.022, 1.02], [0.02, NECK_Y], [0.022, 2.28], [0.034, 2.34], [0.022, 2.4], [0.026, 2.9], [0.05, 2.96], [0.045, top]] as const
  return buildMesh([
    plate(0.0, false),
    plate(HOURGLASS_HEIGHT + 0.02, true),
    ...Array.from({ length: POSTS }, (_, i) => {
      const angle = ((i + 0.5) / POSTS) * TAU + 0.25
      return { x: Math.cos(angle) * POST_RADIUS, z: Math.sin(angle) * POST_RADIUS, points: post, segments: 12 }
    }),
  ])
}
