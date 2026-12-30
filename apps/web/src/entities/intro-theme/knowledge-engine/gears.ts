import { metal, type Mesh, type Pair } from './mesh'
import { MODULE, TAU, parts, pitch, wheels } from './motion'

const PRESSURE = Math.PI / 9
const BACKLASH = 0.055 * MODULE
const DEPTH = 0.23
const BEVEL = 0.009
const inv = (angle: number) => Math.tan(angle) - angle

// Угловой профиль одного эвольвентного зуба от впадины до следующей впадины.
// Выше основной окружности ширина убывает по эвольвенте, ниже — ножка с зазором.
export function tooth(teeth: number, light: boolean): Pair[] {
  const r = pitch(teeth)
  const base = r * Math.cos(PRESSURE)
  const root = r - 1.25 * MODULE
  const tip = r + MODULE
  const start = Math.max(base, root)
  const thickness = Math.PI / (2 * teeth) - BACKLASH / (2 * r)
  const width = (radius: number) => thickness + inv(PRESSURE) - inv(Math.acos(base / radius))
  const flank: Pair[] = []
  if (root < base) flank.push([root, width(start) + 0.09 * MODULE / r])
  const segments = light ? 3 : 5
  for (let i = 0; i <= segments; i++) {
    const radius = start + (tip - start) * i / segments
    flank.push([radius, width(radius)])
  }
  return [...flank.map(([radius, angle]): Pair => [radius, -angle]), ...flank.reverse()]
}

function rim(mesh: Mesh, teeth: number, z: number, material: number, light: boolean) {
  const inner = pitch(teeth) - 2.45 * MODULE
  const profile = tooth(teeth, light)
  const contour: Pair[] = []
  for (let i = 0; i < teeth; i++) {
    for (const [radius, phase] of profile) {
      const t = TAU * i / teeth + phase
      contour.push([radius * Math.cos(t), radius * Math.sin(t)])
    }
  }

  const count = contour.length
  const points = contour.map(([x, y], i) => {
    const [xa, ya] = contour[(i + count - 1) % count]!
    const [xb, yb] = contour[(i + 1) % count]!
    const lenA = Math.hypot(x - xa, y - ya)
    const lenB = Math.hypot(xb - x, yb - y)
    const a = (y - ya) / lenA + (yb - y) / lenB
    const b = (xa - x) / lenA + (x - xb) / lenB
    const k = Math.hypot(a, b)
    const nx = a / k
    const ny = b / k
    const radius = Math.hypot(x, y)
    return { x, y, nx, ny, dx: x / radius, dy: y / radius }
  })

  const top = z + DEPTH
  for (let band = 0; band < 4; band++) {
    for (let i = 0; i <= count; i++) {
      const { x, y, nx, ny, dx, dy } = points[i % count]!
      const a = x - BEVEL * nx
      const b = y - BEVEL * ny
      if (band === 0) {
        mesh.vertex(x, y, z, nx, ny, 0, x, y, material)
        mesh.vertex(x, y, top - BEVEL, nx, ny, 0, x, y, material)
      } else if (band === 1) {
        mesh.vertex(x, y, top - BEVEL, nx, ny, 1, x, y, material)
        mesh.vertex(a, b, top, nx, ny, 1, a, b, material)
      } else if (band === 2) {
        mesh.vertex(a, b, top, 0, 0, 1, a, b, material)
        mesh.vertex(inner * dx, inner * dy, top, 0, 0, 1, inner * dx, inner * dy, material)
      } else {
        mesh.vertex(inner * dx, inner * dy, z, 0, 0, -1, inner * dx, inner * dy, material)
        mesh.vertex(x, y, z, 0, 0, -1, x, y, material)
      }
      if (i) mesh.join()
    }
  }
  const steps = teeth * 2
  mesh.lathe(0, 0, z, [[inner, DEPTH], [inner - 0.014, DEPTH - 0.014], [inner - 0.014, 0], [inner, 0]], material, steps)
}

export function addTrain(mesh: Mesh, light: boolean) {
  wheels.forEach((wheel, i) => {
    mesh.part = parts.firstWheel + i
    const { z, gold, spokes, teeth } = wheel
    const material = gold ? metal.gold : metal.steel
    const inner = pitch(teeth) - 2.45 * MODULE
    const width = 0.037 + inner * 0.019
    const hub = 0.14 + inner * 0.095
    rim(mesh, teeth, z, material, light)
    mesh.ring(0, 0, z, 0.083, hub, DEPTH, material)
    mesh.ring(0, 0, z + DEPTH, 0.09, hub * 0.84, 0.047, gold ? metal.brass : metal.silver, 0.012)
    for (let j = 0; j < spokes; j++) {
      const length = inner - hub
      mesh.rail(0, 0, TAU * j / spokes, z + 0.025, DEPTH - 0.032, [
        [hub * 0.87, width * 1.98], [hub + length * 0.05, width * 1.29],
        [hub + length * 0.21, width * 1.04], [hub + length * 0.7, width * 0.83],
        [hub + length * 0.94, width], [inner, width * 1.75],
      ], material, 0.014)
    }
    mesh.part = parts.fixed
    if (i === 0) return
    const base = z < 0 ? -1.65 : -0.39
    mesh.ring(wheel.x, wheel.y, base, 0, 0.082, z + DEPTH + 0.11 - base, metal.silver, 0.01, 20)
    mesh.ring(wheel.x, wheel.y, base, 0.082, hub * 0.81, z - base - 0.018, metal.graphite, 0.025, 24)
  })
}
