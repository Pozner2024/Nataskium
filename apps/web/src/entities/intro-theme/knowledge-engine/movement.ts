import { addTrain } from './gears'
import { metal, type Mesh, type Section } from './mesh'
import { BALANCE, FORK, IRIS, TAU, parts, wheels } from './motion'

type Point = { x: number; y: number }
const COIL_TURNS = 10
const PLATE_Z = -0.46

export function screw(mesh: Mesh, x: number, y: number, z: number, r: number) {
  mesh.ring(x, y, z, r, r * 1.24, r * 0.18, metal.silver, r * 0.07, 24)
  mesh.ring(x, y, z, 0, r * 0.94, r * 0.24, metal.screw, r * 0.11, 24)
}

function jewel(mesh: Mesh, { x, y }: Point, z: number, r: number) {
  mesh.lathe(x, y, z, [[r, 0], [r, r * 0.12], [r * 0.85, r * 0.23], [r * 0.74, r * 0.24], [r * 0.62, r * 0.09], [r * 0.62, 0]], metal.silver)
  mesh.lathe(x, y, z, [[r * 0.62, 0.01], [r * 0.59, r * 0.23], [r * 0.49, r * 0.34], [r * 0.27, r * 0.36], [r * 0.2, r * 0.23]], metal.ruby)
  mesh.ring(x, y, z, 0, r * 0.19, r * 0.31, metal.silver, 0.016, 18)
}

function bridge(mesh: Mesh, base: Point, tip: Point, z: number, r: number, bow: number, material: number) {
  const angle = Math.atan2(tip.y - base.y, tip.x - base.x)
  const length = Math.hypot(tip.y - base.y, tip.x - base.x)
  const h = 0.28
  const shoulder = r * 1.52
  mesh.ring(base.x, base.y, 0.38, 0, shoulder * 0.88, z - 0.38, metal.graphite, 0.06)
  const sections: Section[] = [
    [0, shoulder], [length * 0.16, r * 1.39, bow * 0.45], [length * 0.34, r * 0.94, bow * 0.85],
    [length * 0.47, r * 0.73, bow], [length * 0.64, r * 0.57, bow * 0.89],
    [length * 0.79, r * 0.55, bow * 0.54], [length * 0.93, r * 0.83, bow * 0.13], [length, r],
  ]
  mesh.rail(base.x, base.y, angle, z, h, sections, material, 0.064)
  if (length > 4.1) {
    const inset = sections.slice(1, -2).map(([s, w, offset]): Section => [s, w * 0.31, offset])
    inset[0]![0] = r * 1.34
    inset.push([length - r * 1.12, 0.018, bow * 0.28])
    mesh.rail(base.x, base.y, angle, z + h, 0.014, inset, metal.graphite, 0.006)
  }
  mesh.ring(base.x, base.y, z, 0, r * 1.52, h - 0.005, material, 0.062)
  mesh.ring(tip.x, tip.y, z, 0, r, h - 0.005, material, 0.052)
  screw(mesh, base.x, base.y, z + h, r * 0.62)
  jewel(mesh, tip, z + h, r * 0.76)
  mesh.ring(tip.x, tip.y, 0.38, 0, 0.072, z - 0.38, metal.silver, 0.01, 18)
}

// Сегменты платины несут неподвижные опоры над нижним ярусом колёс.
function arc(mesh: Mesh, point: Point, radius: number, start: number, end: number, width: number, z: number, h: number, material: number) {
  const mid = (start + end) / 2
  const segments = Math.ceil((end - start) * 14)
  const sections: Section[] = Array.from({ length: segments + 1 }, (_, i) => {
    const a = start + i * (end - start) / segments - mid
    return [radius * Math.sin(a), width, -radius * Math.cos(a)]
  })
  mesh.rail(point.x, point.y, mid + Math.PI / 2, z, h, sections, material, 0.045)
}

function plate(mesh: Mesh) {
  const { graphite, steel, silver, gold, brass } = metal
  const steps = mesh.round * 3
  mesh.part = parts.fixed
  mesh.ring(0, 0, -1.83, 9.72, 10.36, 2.25, graphite, 0.098, steps)
  mesh.ring(0, 0, 0.34, 8.62, 10.15, 0.29, steel, 0.097, steps)
  mesh.ring(0, 0, 0.63, 8.75, 8.83, 0.048, silver, 0.016, steps)
  for (const index of [0, 1, 2, 4, 5, 6, 7, 8, 9]) {
    const wheel = wheels[index]!
    const distance = Math.hypot(wheel.x, wheel.y)
    const angle = Math.atan2(wheel.y, wheel.x)
    const width = index === 0 ? 0.47 : 0.32
    mesh.rail(0, 0, angle, PLATE_Z, 0.26, [[distance, width], [distance + 0.75, width * 0.68], [9.58, 0.79]], graphite, 0.048)
    mesh.ring(wheel.x, wheel.y, PLATE_Z, 0, width * 1.51, 0.264, steel, 0.045)
    mesh.ring(wheel.x, wheel.y, -0.2, 0.204, width * 1.3, 0.047, brass, 0.018)
  }
  for (const index of [5, 9]) {
    const w = wheels[index]!
    const r = index === 5 ? 2.67 : 2.23
    mesh.ring(w.x, w.y, -0.19, 0.36, r, 0.092, graphite, 0.02, steps)
    mesh.ring(w.x, w.y, -0.098, r - 0.16, r, 0.061, gold, 0.018, steps)
    for (let i = 0; i < 10; i++) {
      const inner = 0.41 + i * (r - 0.64) / 10
      mesh.ring(w.x, w.y, -0.098, inner, inner + 0.056, 0.048, index === 5 ? steel : brass, 0.012, mesh.round)
    }
  }

  arc(mesh, IRIS, 2.245, -0.3, 1.98, 0.226, -0.39, 0.74, graphite)
  arc(mesh, IRIS, 2.245, 1.92, 3.78, 0.226, -0.39, 0.74, graphite)
  arc(mesh, IRIS, 2.119, 0.41, 2.63, 0.082, 0.35, 0.044, silver)
  arc(mesh, BALANCE, 2.807, -0.58, 1.72, 0.155, -0.43, 0.92, graphite)
  arc(mesh, BALANCE, 2.791, -0.53, 1.69, 0.061, 0.49, 0.046, gold)
  arc(mesh, wheels[5]!, 3.11, 0.15, 2.14, 0.54, 0.49, 0.31, steel)
  arc(mesh, wheels[7]!, 2.78, 2.77, 4.8, 0.35, 0.55, 0.25, brass)
  arc(mesh, wheels[9]!, 2.89, 4.0, 5.94, 0.33, 0.45, 0.23, steel)
  for (const [x, y] of [[-5.786, 8.17], [-0.66, 7.24], [-8.325, -4.01], [2.64, -8.28]] as const) {
    screw(mesh, x, y, x < 0 ? 0.8 : 0.68, 0.177)
  }
}

function supports(mesh: Mesh) {
  mesh.part = parts.fixed
  const { silver, brass, steel, graphite, gold } = metal
  const [center, pinion, third, escape, idler, barrel, west, ratchet, south, drum] = wheels
  bridge(mesh, { x: -9.05, y: 5.34 }, barrel!, 1.08, 0.61, 0.49, brass)
  bridge(mesh, { x: -8.97, y: 3.14 }, west!, 0.81, 0.47, -0.11, steel)
  bridge(mesh, { x: -8.52, y: -6.11 }, ratchet!, 1.04, 0.59, 0.4, steel)
  bridge(mesh, { x: -4.4, y: -9.7 }, drum!, 0.77, 0.64, -0.45, gold)
  bridge(mesh, { x: -6.19, y: -7.51 }, south!, 1.23, 0.44, 0.43, silver)
  bridge(mesh, { x: -7.16, y: -0.45 }, idler!, 1.65, 0.46, 0.24, gold)
  bridge(mesh, { x: 8.86, y: -6.21 }, third!, 1.07, 0.55, -0.12, steel)
  bridge(mesh, { x: 6.01, y: -6.96 }, pinion!, 0.65, 0.39, -0.52, brass)
  bridge(mesh, { x: 9.16, y: 4.81 }, BALANCE, 0.94, 0.44, -0.29, steel)
  bridge(mesh, { x: 1.81, y: 9.18 }, { x: IRIS.x, y: IRIS.y + IRIS.radius + 0.37 }, 0.74, 0.415, 0.07, silver)

  // Верхний мост соединяет опору центральной оси с опорой спуска. Под ним виден ход баланса.
  const length = Math.hypot(escape!.x, escape!.y)
  const bearing = Math.atan2(escape!.y, escape!.x)
  for (const side of [-1, 1]) {
    mesh.rail(0, 0, bearing, 2.28, 0.29, [
      [0, 0.38], [1.32, 0.16, side * 0.26], [3.6, 0.114, side * 0.35],
      [6.8, 0.18, side * 0.4], [length, 0.45],
    ], steel, 0.045)
  }
  mesh.ring(escape!.x, escape!.y, 0.37, 0, 0.071, 2.0, silver)
  mesh.ring(escape!.x, escape!.y, 2.28, 0, 0.54, 0.297, steel)
  jewel(mesh, escape!, 2.58, 0.352)
  mesh.ring(center!.x, center!.y, -1.65, 0, 0.082, 4.41, silver)
  mesh.ring(0, 0, 0.45, 0.082, 0.2, 1.86, graphite)
  mesh.ring(0, 0, 2.265, 0, 0.69, 0.31, steel, 0.08)
  mesh.ring(0, 0, 2.575, 0.1, 0.5, 0.08, gold)
}

function hairspring(mesh: Mesh) {
  const steps = COIL_TURNS * mesh.round
  const start = 0.24
  const end = 1.54
  const wire = 0.022
  for (let side = 0; side < 3; side++) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const angle = TAU * COIL_TURNS * t + 0.69
      const radius = start + (end - start) * t
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      const n = 1 - side
      for (let j = 0; j <= 1; j++) {
        const corner = side + j
        const r = radius + (corner < 2 ? wire : -wire)
        const z = corner === 0 || corner === 3 ? 0.52 : 0.63
        mesh.vertex(r * dx, r * dy, z, n * dx, n * dy, 1 - Math.abs(n), t, 0, metal.spring)
      }
      if (i) mesh.join()
    }
  }
}

function balance(mesh: Mesh) {
  const { x, y, radius: r } = BALANCE
  const { gold, steel, brass, silver } = metal
  mesh.ring(x, y, -1.65, 0, 0.15, 1.28, steel)
  mesh.ring(x, y, -0.3, 0.077, 0.233, 0.13, metal.graphite, 0.017)
  mesh.ring(x, y, PLATE_Z, 2.26, 2.7, 0.24, steel, 0.046, mesh.round * 3)
  mesh.ring(x, y, -0.22, 2.56, 2.66, 0.022, brass, 0.01, mesh.round * 3)
  mesh.ring(x, y, -0.37, 0, 0.074, 1.32, silver)
  mesh.ring(x + 1.54 * Math.cos(0.69), y + 1.54 * Math.sin(0.69), 0.5, 0, 0.074, 0.45, brass)
  mesh.part = parts.balance
  const steps = mesh.round * 3
  mesh.lathe(0, 0, 0, [[r, -0.13], [r, 0.31], [r - 0.038, 0.356], [r - 0.15, 0.356], [r - 0.19, 0.31], [r - 0.19, -0.13], [r, -0.13]], gold, steps)
  mesh.ring(0, 0, -0.16, 0.075, 0.37, 0.48, brass)
  mesh.ring(0, 0, 0.32, 0.08, 0.236, 0.37, silver)
  for (let i = 0; i < 3; i++) {
    const angle = TAU * i / 3
    mesh.rail(0, 0, angle, 0.06, 0.22, [[0.28, 0.206], [0.53, 0.13], [1.88, 0.067], [r - 0.17, 0.17]], gold)
    for (const offset of [-0.48, 0.48]) {
      const a = angle + offset
      mesh.rail(0, 0, a, -0.042, 0.28, [[r - 0.4, 0.11], [r - 0.19, 0.14]], brass)
      screw(mesh, (r - 0.29) * Math.cos(a), (r - 0.29) * Math.sin(a), 0.238, 0.077)
    }
  }
  mesh.part = parts.spring
  hairspring(mesh)
}

function escapement(mesh: Mesh) {
  const a = Math.atan2(BALANCE.y - FORK.y, BALANCE.x - FORK.x)
  mesh.part = parts.fixed
  mesh.ring(FORK.x, FORK.y, -1.66, 0, 0.102, 1.46, metal.steel)
  mesh.part = parts.fork
  mesh.rail(0, 0, a, -0.34, 0.13, [[-0.18, 0.18], [0, 0.21], [0.66, 0.082], [2.4, 0.06], [2.72, 0.15]], metal.brass)
  const pallet = -0.45
  for (const side of [-1, 1]) {
    const offset = side * 0.58
    mesh.rail(0, 0, a, -0.34, 0.13, [[pallet, 0.106, offset], [-0.12, 0.102, offset * 0.68], [0.11, 0.124]], metal.brass)
    const x = Math.cos(a) * pallet - Math.sin(a) * offset
    const y = Math.sin(a) * pallet + Math.cos(a) * offset
    mesh.ring(x, y, -0.27, 0, 0.085, 0.46, metal.ruby, 0.016, 12)
  }
}

function iris(mesh: Mesh) {
  const { radius: r, z } = IRIS
  const steps = mesh.round * 3
  mesh.part = parts.iris
  mesh.ring(0, 0, -0.44, r - 0.28, r, 0.89, metal.graphite, 0.055, steps)
  mesh.ring(0, 0, 0.45, r - 0.255, r - 0.064, 0.058, metal.steel, 0.025, steps)
  mesh.ring(0, 0, 0.5, r - 0.247, r - 0.223, 0.018, metal.gold, 0.008, steps)
  for (let i = 0; i < 8; i++) {
    const angle = TAU * i / 8
    screw(mesh, (r - 0.15) * Math.cos(angle), (r - 0.15) * Math.sin(angle), 0.508, 0.06)
  }
  mesh.part = parts.collar
  mesh.ring(0, 0, z, r - 0.433, r - 0.294, 0.292, metal.gold, 0.029, steps)
  mesh.ring(0, 0, z, r - 0.52, r - 0.436, 0.216, metal.silver, 0.03, steps)
  mesh.part = parts.blades
  mesh.ring(0, 0, z - 0.11, 0, r - 0.485, 0.11, metal.blade, 0.015, steps)
}

export function addMovement(mesh: Mesh, light: boolean) {
  supports(mesh)
  balance(mesh)
  escapement(mesh)
  plate(mesh)
  addTrain(mesh, light)
  iris(mesh)
  mesh.part = parts.fixed
  mesh.ring(0, 0, -1.92, 0, 10.66, 0.27, metal.pearl, 0.08, mesh.round * 3)
}
