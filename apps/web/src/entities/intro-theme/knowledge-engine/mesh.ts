import { TAU, parts } from './motion'

export type Pair = [number, number]
export type Section = [along: number, halfWidth: number, offset?: number]
export const STRIDE = 10
export const metal = {
  steel: 0, silver: 1, gold: 2, brass: 3, graphite: 4, black: 5, ruby: 6,
  screw: 7, pearl: 8, leather: 9, spring: 10, blade: 11, dial: 12, enamel: 13,
} as const

// Координаты и нормаль, локальные UV обработки, материал и номер оси.
export class Mesh {
  vertices: number[] = []
  indices: number[] = []
  part: number = parts.fixed
  round: number
  constructor(light: boolean) {
    this.round = light ? 32 : 48
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, material: number) {
    this.vertices.push(x, y, z, nx, ny, nz, u, v, material, this.part)
  }

  // Полоса из последовательных пар вершин
  join() {
    const i = this.vertices.length / STRIDE - 4
    this.indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
  }

  // Соседние стороны профиля не делят нормали: на фаске появляется свой блик.
  lathe(x: number, y: number, z: number, profile: Pair[], material: number, steps = this.round, cushion = false) {
    const outline = Array.from({ length: steps + 1 }, (_, i) => {
      const t = TAU * i / steps
      const a = Math.cos(t)
      const b = Math.sin(t)
      if (!cushion) return [a, b, a, b] as const
      const power = 2.96
      const ratio = 1.075
      const r = (Math.abs(a) ** power + Math.abs(b) ** power) ** (-1 / power)
      const nx = a * Math.abs(a) ** (power - 2)
      const ny = b * Math.abs(b) ** (power - 2) / ratio
      const length = Math.hypot(nx, ny)
      return [r * a, r * b * ratio, nx / length, ny / length] as const
    })
    for (let j = 1; j < profile.length; j++) {
      const [r, h] = profile[j - 1]!
      const [s, k] = profile[j]!
      if (!r && !s) continue
      const length = Math.hypot(k - h, r - s)
      const outward = (k - h) / length
      const up = (r - s) / length
      for (let i = 0; i <= steps; i++) {
        const [a, b, dx, dy] = outline[i]!
        this.vertex(x + r * a, y + r * b, z + h, dx * outward, dy * outward, up, r * a, r * b, material)
        this.vertex(x + s * a, y + s * b, z + k, dx * outward, dy * outward, up, s * a, s * b, material)
        if (i) this.join()
      }
    }
  }

  ring(x: number, y: number, z: number, inner: number, outer: number, height: number, material: number, bevel = 0.02, steps = this.round) {
    const edge = Math.min(bevel, height * 0.45, (outer - inner) * 0.4)
    const profile: Pair[] = [[outer, 0], [outer, height - edge], [outer - edge, height], [inner ? inner + edge : 0, height]]
    if (inner) profile.push([inner, height - edge], [inner, 0])
    profile.push([outer, 0])
    // Отдельное дно, чтобы кромка вала не стала конусом.
    if (!inner) profile.splice(-1, 0, [0, 0])
    this.lathe(x, y, z, profile, material, steps)
  }

  // Переменное сечение для стрелок, спиц и мостов. Участки по порядку от начала до конца.
  rail(x: number, y: number, angle: number, z: number, height: number, sections: Section[], material: number, bevel = 0.02) {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const edge = Math.min(bevel, height * 0.45)
    const diag = Math.SQRT1_2
    const bands = [[0, 1], [diag, diag], [1, 0], [0, -1], [-1, 0], [-diag, diag]] as const
    // Координаты поперечного контура в локальных осях.
    const corners = (width: number) => {
      const w = Math.max(0, width - edge)
      return [[-w, height], [w, height], [width, height - edge], [width, 0], [-width, 0], [-width, height - edge]] as const
    }
    const contour = sections.map(([, width]) => corners(width))
    for (let j = 0; j < bands.length; j++) {
      const other = (j + 1) % bands.length
      const [side, up] = bands[j]!
      for (let i = 0; i < sections.length; i++) {
        const [along, , offset = 0] = sections[i]!
        const lo = sections[Math.max(0, i - 1)]!
        const hi = sections[Math.min(sections.length - 1, i + 1)]!
        const lean = ((hi[2] ?? 0) - (lo[2] ?? 0) + Math.sign(side) * (hi[1] - lo[1])) / (hi[0] - lo[0])
        const k = side / Math.hypot(lean, 1)
        for (const index of [j, other]) {
          const [across, h] = contour[i]![index]!
          this.vertex(x + c * along - s * (across + offset), y + s * along + c * (across + offset), z + h,
            -k * (s + c * lean), k * (c - s * lean), up, along, across, material)
        }
        if (i) this.join()
      }
    }
    for (const i of [0, sections.length - 1]) {
      const [along, , offset = 0] = sections[i]!
      const end = i === 0 ? -1 : 1
      const first = this.vertices.length / STRIDE
      for (const [across, h] of contour[i]!) {
        this.vertex(x + c * along - s * (across + offset), y + s * along + c * (across + offset), z + h,
          end * c, end * s, 0, along, across, material)
      }
      for (let j = 1; j < contour[i]!.length - 1; j++) {
        this.indices.push(first, first + j + (end > 0 ? 1 : 0), first + j + (end > 0 ? 0 : 1))
      }
    }
  }
}
