// Ветки разрезаны на куски: то, что за краем кадра, видеокарта не считает. Сами цветы не меняются, другим становится только порядок треугольников
import { STRIDE, type Vector } from '../../stage/mesh'
import type { Cluster } from './mesh'

const CELL = 22
const { floor, min, max, hypot } = Math

export function clusterTriangles(vertices: Float32Array, indices: Uint32Array, start: number, end: number): Cluster[] {
  const cells = new Map<string, number[]>()
  const middle = (triangle: number, axis: number) => [0, 1, 2].reduce((sum, corner) => sum + vertices[indices[triangle + corner]! * STRIDE + axis]!, 0) / 3
  for (let i = start; i < end; i += 3) {
    const key = [0, 1, 2].map((axis) => floor(middle(i, axis) / CELL)).join()
    const cell = cells.get(key)
    if (cell) cell.push(indices[i]!, indices[i + 1]!, indices[i + 2]!)
    else cells.set(key, [indices[i]!, indices[i + 1]!, indices[i + 2]!])
  }
  let offset = start
  return [...cells.values()].map((corners) => {
    indices.set(corners, offset)
    offset += corners.length
    return { start: offset - corners.length, end: offset, ...findBounds(vertices, corners) }
  })
}

function findBounds(vertices: Float32Array, corners: number[]) {
  const low: Vector = [Infinity, Infinity, Infinity]
  const high: Vector = [-Infinity, -Infinity, -Infinity]
  const point = (corner: number) => [0, 1, 2].map((axis) => vertices[corner * STRIDE + axis]!) as Vector
  for (const corner of corners) {
    point(corner).forEach((x, axis) => {
      low[axis] = min(low[axis]!, x)
      high[axis] = max(high[axis]!, x)
    })
  }
  const center = low.map((x, axis) => (x + high[axis]!) / 2) as Vector
  const radius = corners.reduce((far, corner) => max(far, hypot(...point(corner).map((x, axis) => x - center[axis]!))), 0)
  return { center, radius }
}
