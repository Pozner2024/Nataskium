import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildRoom } from './build'
import type { Room } from './mesh'
import { type Models, packModels, unpackModels } from './models'

const STRIDE = 9
const PRECISION = 5

describe('«Бабочка»: геометрия класса', () => {
  let models: Models
  let room: Room

  beforeAll(async () => {
    const file = await readFile(new URL('./models.bin', import.meta.url))
    models = unpackModels(Uint8Array.from(file).buffer)
    room = buildRoom(models)
  })

  // Числа сняты с прототипа: порядок вершин и групп совпадал с ним побитно
  it('повторяет прототип по числу вершин и порядку групп', () => {
    expect(room.vertices).toHaveLength(429_066 * STRIDE)
    expect(room.groups).toHaveLength(60)
    const special = room.groups.flatMap(({ kind }, index) => (kind === 'solid' ? [] : [[index, kind]]))
    expect(special).toEqual([[18, 'paper'], [27, 'flowers'], [28, 'glass'], [58, 'paper']])
  })

  it('группы идут подряд и вмещают свои вершины', () => {
    let previous = 0
    for (const { start, end, lo, hi } of room.groups) {
      expect(start).toBe(previous)
      expect(end).toBeGreaterThan(start)
      previous = end
      const isInside = [0, 1, 2].every((axis) => {
        for (let i = start * STRIDE + axis; i < end * STRIDE; i += STRIDE) {
          const value = room.vertices[i]!
          if (value < Math.fround(lo[axis]!) || value > Math.fround(hi[axis]!)) return false
        }
        return true
      })
      expect(isInside).toBe(true)
    }
    expect(previous * STRIDE).toBe(room.vertices.length)
  })

  it('растения и книга остались на своих местах', () => {
    const bounds = (index: number) => [...room.groups[index]!.lo, ...room.groups[index]!.hi]
    const expected: Record<number, number[]> = {
      22: [1.5338, 0.481068, 6.898924, 3.004859, 2.340599, 8.304634],
      27: [-2.356374, 0.897243, 7.041928, -1.574514, 1.679001, 7.821397],
      28: [-2.137, 0.873, 7.323, -1.943, 1.11, 7.517],
      31: [-9.886523, 4.101941, 5.414412, -7.076516, 11.735193, 10.185009],
      58: [-2.385, 0.8, 2.8175, -1.885, 0.825925, 3.1025],
    }
    for (const [index, values] of Object.entries(expected)) {
      bounds(Number(index)).forEach((value, i) => expect(value).toBeCloseTo(values[i]!, PRECISION))
    }
  })

  it('модели книг не меняются при упаковке', () => {
    expect(models.cover).toHaveLength(3444)
    expect(models.coverFar).toHaveLength(276)
    expect(unpackModels(packModels(models).buffer as ArrayBuffer)).toEqual(models)
  })
})
