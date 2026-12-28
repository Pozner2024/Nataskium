// Песочные часы: тела вращения, дерево и бронза — один буфер, стекло — отдельно
import { lookAt, type View } from './camera'

export const HOURGLASS_STRIDE = 28
const MIDDLE = 5.55
const TAU = Math.PI * 2

export const MATERIALS = { bronze: 0, gold: 1, black: 2, sand: 3, glass: 4 } as const
type Material = keyof typeof MATERIALS
type Profile = readonly (readonly [number, number])[]

export type Mesh = { vertices: Float32Array; indices: Uint32Array }

function createLathe() {
  const vertices: number[] = []
  const indices: number[] = []

  function spin(profile: Profile, material: Material, x = 0, y = 0, sides = 96) {
    const base = vertices.length / 7
    profile.forEach(([radius, z], row) => {
      const [before, after] = [profile[Math.max(0, row - 1)]!, profile[Math.min(profile.length - 1, row + 1)]!]
      const [dr, dz] = [after[0] - before[0], after[1] - before[1]]
      const length = Math.hypot(dr, dz) || 1
      for (let i = 0; i <= sides; i++) {
        const [c, s] = [Math.cos((TAU * i) / sides), Math.sin((TAU * i) / sides)]
        vertices.push(x + radius * c, y + radius * s, z, (c * dz) / length, (s * dz) / length, -dr / length, MATERIALS[material])
        if (row === 0 || i === sides) continue
        const k = base + row * (sides + 1) + i
        indices.push(k - sides - 1, k - sides, k + 1, k - sides - 1, k + 1, k)
      }
    })
  }

  const bead = (radius: number, z: number, width: number, material: Material, x = 0, y = 0, sides = 96) =>
    spin(Array.from({ length: 9 }, (_, i) => [radius + width * Math.cos((TAU * i) / 8), z + width * Math.sin((TAU * i) / 8)] as const), material, x, y, sides)

  return { spin, bead, build: (): Mesh => ({ vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }) }
}

function curve(points: readonly (readonly [number, number])[]): [number, number][] {
  const steps = 30
  return Array.from({ length: steps }, (_, i) => {
    const t = i / steps
    const weights = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
    return [0, 1].map((axis) => weights.reduce((sum, weight, k) => sum + weight * points[k]![axis]!, 0)) as [number, number]
  })
}

const BULB = [
  ...curve([[0.121, 0], [0.121, 0.57], [1.89, 1.78], [1.89, 3.14]]),
  ...curve([[1.89, 3.14], [1.89, 4.14], [1.33, 4.55], [0.8, 4.56]]),
]
const CROWN: Profile = [
  [0.001, 4.52], [1.54, 4.52], [1.67, 4.53], [1.74, 4.6], [1.76, 4.73], [2.49, 4.73], [2.57, 4.76], [2.65, 4.84], [2.65, 4.92],
  [2.56, 4.96], [2.56, 5.08], [2.69, 5.11], [2.72, 5.16], [2.7, 5.23], [2.62, 5.27], [2.34, 5.3], [2.21, 5.37], [0.001, 5.37],
]
const CROWN_BEADS = [[2.63, 4.84, 0.052, 'gold'], [2.56, 5.02, 0.054, 'black'], [2.7, 5.18, 0.047, 'gold'], [1.74, 4.65, 0.045, 'gold'], [2.21, 5.34, 0.04, 'gold']] as const
const PILLAR: Profile = [
  [0.095, 0], [0.096, 3.54], [0.14, 3.69], [0.175, 3.72], [0.14, 3.79], [0.127, 4.15], [0.19, 4.25], [0.225, 4.39], [0.19, 4.48], [0.26, 4.57], [0.26, 4.76],
]
const PILLAR_BEADS = [[0.15, 3.71], [0.14, 3.84], [0.2, 4.28], [0.24, 4.59]] as const
const PILLAR_ANGLES = [0.035, Math.PI + 0.035, Math.PI / 2 + 0.035]
const PILLAR_SIDES = 20

// Верх и низ часов зеркальны; порядок точек сохраняет нормали наружу
const mirrored = (profile: Profile): Profile => [
  ...[...profile.slice(1)].reverse().map(([r, z]) => [r, MIDDLE - z] as const),
  ...profile.map(([r, z]) => [r, MIDDLE + z] as const),
]

export function hourglassBody(): Mesh {
  const { spin, bead, build } = createLathe()
  spin(CROWN.map(([r, z]) => [r, MIDDLE + z] as const), 'bronze')
  spin([...CROWN].reverse().map(([r, z]) => [r, MIDDLE - z] as const), 'bronze')
  for (const sign of [-1, 1]) for (const [r, z, width, material] of CROWN_BEADS) bead(r, MIDDLE + sign * z, width, material)
  for (const angle of PILLAR_ANGLES) {
    const [x, y] = [2.3 * Math.cos(angle), 2.3 * Math.sin(angle)]
    spin(mirrored(PILLAR), 'bronze', x, y, PILLAR_SIDES)
    for (const sign of [-1, 1]) for (const [r, z] of PILLAR_BEADS) bead(r, MIDDLE + sign * z, 0.034, 'gold', x, y, PILLAR_SIDES)
  }
  const inside = BULB.map(([r, z]) => [r - 0.017, z] as const)
  spin([[0.001, MIDDLE], ...inside.filter(([, z]) => z < 2.76).map(([r, z]) => [r, MIDDLE + z] as const), [1.78, MIDDLE + 2.76], [0.001, MIDDLE + 2.59]], 'sand')
  spin([[0.01, MIDDLE - 4.58], ...inside.filter(([, z]) => z > 3.51).reverse().map(([r, z]) => [r, MIDDLE - z] as const), [0.18, MIDDLE - 2.36], [0.01, MIDDLE - 2.32]], 'sand')
  return build()
}

export function hourglassGlass(): Mesh {
  const { spin, build } = createLathe()
  spin(mirrored(BULB), 'glass')
  return build()
}

// Наезд на горловину: кадр и расстояние до неё
const DIVE = [[1, 23], [9, 21.8], [17, 16.9], [25, 7.8], [31, 2.1], [36, 0.065]] as const

function distanceAt(frame: number): number {
  const last = DIVE.length - 1
  if (frame <= DIVE[0][0]) return DIVE[0][1]
  if (frame >= DIVE[last]![0]) return DIVE[last]![1]
  const i = DIVE.findIndex(([at]) => at > frame) - 1
  const slope = (k: number) => (k <= 0 || k >= last ? 0 : (DIVE[k + 1]![1] - DIVE[k - 1]![1]) / (DIVE[k + 1]![0] - DIVE[k - 1]![0]))
  const [from, to] = [DIVE[i]!, DIVE[i + 1]!]
  const span = to[0] - from[0]
  const t = (frame - from[0]) / span
  return (2 * t ** 3 - 3 * t * t + 1) * from[1] + (t ** 3 - 2 * t * t + t) * span * slope(i) + (3 * t * t - 2 * t ** 3) * to[1] + (t ** 3 - t * t) * span * slope(i + 1)
}

export function diveCamera(frame: number): View {
  const distance = distanceAt(frame)
  const neck = MIDDLE - 0.43 * Math.max(0, 1 - distance / 13)
  return lookAt([0.446 * distance, -0.895 * distance, neck - 0.086 * distance], [0, 0, neck])
}
