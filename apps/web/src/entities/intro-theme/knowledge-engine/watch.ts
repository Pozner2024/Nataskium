import { metal, Mesh, STRIDE } from './mesh'
import { TAU, parts } from './motion'
import { addMovement, screw } from './movement'

export type Batch = { first: number; count: number; instances: number }
export type Watch = { vertices: Float32Array; indices: Uint32Array; batches: Batch[] }

function casework(mesh: Mesh) {
  const { silver, steel, graphite, brass, leather } = metal
  const steps = mesh.round * 4
  const body = (profile: [number, number][], material: number) => mesh.lathe(0, 0, 0, profile, material, steps, true)
  body([[11.2, -2.04], [11.77, -1.32], [11.77, 3.66], [11.62, 3.83], [10.26, 3.83], [10.26, -2.04], [11.2, -2.04]], steel)
  body([[11.78, 3.34], [11.8, 3.45], [11.78, 3.58]], graphite)
  body([[11.63, 3.83], [11.68, 3.9], [11.68, 4.19], [11.43, 4.59]], silver)
  body([[11.43, 4.59], [11.314, 4.65], [11.27, 4.65]], silver)
  body([[11.27, 4.65], [10.812, 4.65], [10.73, 4.61]], steel)
  body([[10.73, 4.61], [10.63, 4.51]], graphite)
  body([[10.63, 4.51], [10.59, 4.59]], brass)
  body([[10.59, 4.59], [10.37, 4.42], [10.35, 4.1]], silver)
  body([[10.35, 4.1], [10.19, 4.1], [10.1, 3.96], [10.1, 3.7]], graphite)
  body([[10.1, 3.7], [10, 3.7], [9.97, 3.66], [9.97, 3.39]], brass)
  body([[9.97, 3.39], [9.35, 3.24], [9.28, 3.15], [9.28, 2.77], [9.35, 2.66], [10.3, 2.66]], graphite)
  body([[9.29, 3.16], [9.24, 3.11], [9.24, 3.05]], silver)
  body([[9.98, 3.72], [9.12, 3.72], [9.06, 3.64], [9.06, 3.44], [9.91, 3.44]], metal.dial)
  body([[9.06, 3.64], [9.018, 3.59], [9.018, 3.51]], silver)
  body([[10.32, -1.65], [9.2, -1.65], [9.2, -1.94]], graphite)
  body([[10.32, 0.62], [8.085, 0.63], [7.95, 0.49], [7.95, 0.41], [10.36, 0.41]], metal.pearl)
  body([[8.085, 0.63], [8.16, 0.664], [8.21, 0.63]], silver)
  body([[10.31, 2.66], [9.04, 2.65], [8.93, 2.57], [8.93, 2.43], [9.68, 0.65]], graphite)
  for (const sign of [-1, 1]) {
    const angle = sign * Math.PI / 2
    mesh.rail(0, 0, angle, -0.8, 2.45, [[11.7, 5.3], [14.3, 5.3], [18, 5.07], [80, 4.87]], leather, 0.39)
    for (const side of [-1, 1]) {
      mesh.rail(side * 5.96, 0, angle, -1.14, 3.97, [[10.85, 1.14], [12.73, 0.65], [14.15, 0.55]], steel, 0.19)
      mesh.rail(side * 4.54, 0, angle, 1.59, 0.094, [[12.2, 0.071], [17.36, 0.071], [25.9, 0.071]], leather)
    }
    for (const side of [-1, 1]) screw(mesh, side * 8.74, sign * 9.36, 4.65, 0.223)
  }
}

function crown(mesh: Mesh) {
  const first = mesh.vertices.length
  mesh.lathe(0, 0, 11.76, [[0.94, 0], [0.94, 0.37], [1.32, 0.43], [1.37, 0.56], [1.37, 1.68], [1.29, 1.84], [1.16, 1.89], [0.97, 1.89], [0.8, 1.93], [0, 1.93]], metal.steel)
  const flutes = 36
  for (let i = 0; i < flutes; i++) {
    const angle = TAU * i / flutes
    mesh.rail(0, 0, angle, 12.31, 1.08, [[1.36, 0.092], [1.47, 0.061]], metal.silver)
  }
  for (let i = first; i < mesh.vertices.length; i += STRIDE) {
    const v = mesh.vertices
    const [x, y, z, nx, ny, nz] = v.slice(i, i + 6)
    v[i] = z!
    v[i + 1] = x!
    v[i + 2] = y! + 1.2
    v[i + 3] = nz!
    v[i + 4] = nx!
    v[i + 5] = ny!
  }
}

function dial(mesh: Mesh) {
  const marks = 60
  for (let i = 0; i < marks; i++) {
    const angle = i * TAU / marks
    const radius = (Math.abs(Math.cos(angle)) ** 2.96 + Math.abs(Math.sin(angle) / 1.075) ** 2.96) ** (-1 / 2.96)
    const outer = 9.875 * radius
    if (i % 5) {
      mesh.rail(0, 0, angle, 3.72, 0.038, [[outer - 0.32, 0.024], [outer, 0.024]], metal.silver, 0.009)
      continue
    }
    const inner = 8.66 * radius
    const pair = i % 15 === 0
    for (const offset of pair ? [-0.133, 0.133] : [0]) {
      const width = pair ? 0.088 : 0.131
      mesh.rail(0, 0, angle, 3.72, 0.17, [[inner, width * 0.8, offset], [outer, width, offset]], metal.gold, 0.04)
      mesh.rail(0, 0, angle, 3.89, 0.01, [[inner + 0.11, width * 0.39, offset], [outer - 0.11, width * 0.43, offset]], metal.enamel, 0.003)
    }
  }
}

function hands(mesh: Mesh) {
  const { gold, enamel, silver, graphite } = metal
  mesh.ring(0, 0, 2.65, 0, 0.28, 1.48, graphite)
  for (const hour of [true, false]) {
    mesh.part = hour ? parts.hour : parts.minute
    const tip = hour ? 5.8 : 8.21
    const z = hour ? 3.18 : 3.54
    const width = hour ? 0.3 : 0.24
    mesh.ring(0, 0, z, 0.183, 0.48, 0.156, gold, 0.038)
    mesh.rail(0, 0, 0, z - 0.045, 0.045, [[tip * 0.51, width * 1.17], [tip * 0.62, width * 1.47], [tip + 0.16, 0.012]], graphite)
    for (const side of [-1, 1]) {
      mesh.rail(0, 0, 0, z, 0.14, [[0.38, 0.084, width * side], [1.32, 0.073, width * side * 0.86], [tip * 0.54, 0.052, side * width * 0.68]], silver, 0.028)
    }
    mesh.rail(0, 0, 0, z, 0.14, [[tip * 0.52, width * 0.93], [tip * 0.62, width * 1.15], [tip, 0.014]], gold, 0.052)
    mesh.rail(0, 0, 0, z + 0.14, 0.016, [[tip * 0.57, width * 0.41], [tip * 0.62, width * 0.61], [tip * 0.92, 0.01]], enamel, 0.005)
  }
  mesh.part = parts.second
  mesh.ring(0, 0, 3.9, 0.087, 0.36, 0.126, silver)
  mesh.rail(0, 0, 0, 3.91, 0.078, [[-1.6, 0.071], [0, 0.055], [8.44, 0.022]], gold, 0.014)
  mesh.ring(-1.88, 0, 3.9, 0.234, 0.342, 0.083, gold)
  mesh.part = parts.fixed
  mesh.ring(0, 0, 4.026, 0, 0.197, 0.091, graphite)
  mesh.ring(0, 0, 4.117, 0, 0.112, 0.036, silver)
}

export function buildWatch(light: boolean): Watch {
  const mesh = new Mesh(light)
  const batches: Batch[] = []
  let first = 0
  function batch(instances = 1) {
    batches.push({ first, count: mesh.indices.length - first, instances })
    first = mesh.indices.length
  }

  hands(mesh)
  dial(mesh)
  casework(mesh)
  crown(mesh)
  batch()
  addMovement(mesh, light)
  batch()
  mesh.part = parts.collar
  mesh.rail(0, 0, 0, 0.372, 0.012, [[1.583, 0.009], [1.642, 0.009]], metal.graphite, 0.002)
  batch(96)
  return { vertices: new Float32Array(mesh.vertices), indices: new Uint32Array(mesh.indices), batches }
}
