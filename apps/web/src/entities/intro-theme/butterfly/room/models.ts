// Обложки книг из models.bin: на странице файл только загружается, разбирает его воркер
import type { Vector } from '../math'

export type Models = { cover: Vector[]; coverFar: Vector[] }

// Координаты в прототипе записаны с шестью знаками: деление возвращает ровно те же числа
const UNITS = 1_000_000
const HEADER_LENGTH = 2

// Для каждой модели: число точек и число вершин, затем точки (Int32) и порядок вершин (Uint16)
export function packModels({ cover, coverFar }: Models): Uint8Array {
  const parts = [cover, coverFar].flatMap((corners) => {
    const order = new Map<string, number>()
    const points: number[] = []
    const indices = corners.map((corner) => {
      const key = corner.join()
      if (!order.has(key)) {
        order.set(key, order.size)
        points.push(...corner.map((value) => Math.round(value * UNITS)))
      }
      return order.get(key)!
    })
    // Чётное число индексов: следующая модель начинается на границе четырёх байтов
    if (indices.length % 2) throw new Error('У модели нечётное число вершин')
    return [Int32Array.of(order.size, indices.length), Int32Array.from(points), Uint16Array.from(indices)]
  })
  const packed = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0))
  let offset = 0
  for (const part of parts) {
    packed.set(new Uint8Array(part.buffer), offset)
    offset += part.byteLength
  }
  return packed
}

export function unpackModels(buffer: ArrayBuffer): Models {
  let offset = 0
  function next(): Vector[] {
    const [pointCount, indexCount] = new Int32Array(buffer, offset, HEADER_LENGTH) as unknown as [number, number]
    offset += HEADER_LENGTH * Int32Array.BYTES_PER_ELEMENT
    const values = new Int32Array(buffer, offset, pointCount * 3)
    offset += values.byteLength
    const indices = new Uint16Array(buffer, offset, indexCount)
    offset += indices.byteLength
    return Array.from(indices, (index): Vector => [values[index * 3]! / UNITS, values[index * 3 + 1]! / UNITS, values[index * 3 + 2]! / UNITS])
  }
  return { cover: next(), coverFar: next() }
}
