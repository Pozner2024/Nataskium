// Сетка книги и шкафа: место, нормаль, uv, материал и добавка — десять чисел на вершину
import type { Vector } from '../stage/mesh'

export const MATERIAL = { page: 0, edge: 1, cloth: 2, endpaper: 3, gold: 4, table: 5, shelf: 6, spine: 7 } as const
export type Material = (typeof MATERIAL)[keyof typeof MATERIAL]
// end — сколько чисел записано; isReused — та же книга в новой позе: меняются только места и нормали
export type Sheets = { vertices: number[]; indices: Record<number, number[]>; end: number; isReused: boolean }
type Sampler<T> = (i: number, j: number) => T

export const STRIDE = 10
export const createSheets = (previous?: Sheets): Sheets => ({ vertices: previous?.vertices ?? [], indices: previous?.indices ?? {}, end: 0, isReused: Boolean(previous) })

// Поверхность по рядам точек; нормаль — по соседям. Книга собирается на каждом кадре раскрытия, поэтому без лишних массивов
export function addSheet(sheets: Sheets, rows: Vector[][], uv: Sampler<[number, number]>, material: Material, extra: Sampler<number> = () => 0) {
  const { vertices, indices, isReused } = sheets
  const first = sheets.end / STRIDE
  const width = rows[0]!.length
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j]!
    const below = rows[Math.max(j - 1, 0)]!
    const above = rows[Math.min(j + 1, rows.length - 1)]!
    for (let i = 0; i < width; i++, sheets.end += STRIDE) {
      const point = row[i]!
      const a = row[Math.max(i - 1, 0)]!
      const b = row[Math.min(i + 1, width - 1)]!
      const c = below[i]!
      const d = above[i]!
      const ux = b[0] - a[0]
      const uy = b[1] - a[1]
      const uz = b[2] - a[2]
      const vx = d[0] - c[0]
      const vy = d[1] - c[1]
      const vz = d[2] - c[2]
      const nx = uy * vz - uz * vy
      const ny = uz * vx - ux * vz
      const nz = ux * vy - uy * vx
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      if (isReused) {
        const at = sheets.end
        vertices[at] = point[0]
        vertices[at + 1] = point[1]
        vertices[at + 2] = point[2]
        vertices[at + 3] = nx / length
        vertices[at + 4] = ny / length
        vertices[at + 5] = nz / length
        continue
      }
      const place = uv(i, j)
      vertices.push(point[0], point[1], point[2], nx / length, ny / length, nz / length, place[0], place[1], material, extra(i, j))
    }
  }
  if (isReused) return
  const triangles = (indices[material] ??= [])
  for (let j = 1; j < rows.length; j++) {
    for (let i = 1; i < width; i++) {
      const k = first + j * width + i
      triangles.push(k - width - 1, k - width, k, k - width - 1, k, k - 1)
    }
  }
}
