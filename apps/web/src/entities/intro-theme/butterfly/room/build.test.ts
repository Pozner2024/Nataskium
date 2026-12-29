import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildRoom } from './build'
import type { Room } from './mesh'
import { type Models, packModels, unpackModels } from './models'

const STRIDE = 9
const PRECISION = 5
// Вес зависит от места вершины: перестановка изменит сумму
const WEIGHTS = 97

describe('«Бабочка»: геометрия класса', () => {
  let models: Models
  let room: Room
  // Вершины в порядке треугольников, как в прототипе
  let unfolded: Float32Array

  beforeAll(async () => {
    const file = await readFile(new URL('./models.bin', import.meta.url))
    models = unpackModels(Uint8Array.from(file).buffer)
    room = buildRoom(models)
    unfolded = new Float32Array(room.indices.length * STRIDE)
    room.indices.forEach((vertex, i) => unfolded.set(room.vertices.subarray(vertex * STRIDE, (vertex + 1) * STRIDE), i * STRIDE))
  })

  // Числа сняты с прототипа: порядок вершин и групп совпадал с ним побитно
  it('повторяет прототип по числу вершин и порядку групп', () => {
    expect(room.indices).toHaveLength(429_066)
    expect(room.groups).toHaveLength(60)
    const special = room.groups.flatMap(({ kind }, index) => (kind === 'solid' ? [] : [[index, kind]]))
    expect(special).toEqual([[18, 'paper'], [27, 'flowers'], [28, 'glass'], [58, 'paper']])
  })

  it('развёрнутые по индексам вершины те же и в том же порядке, что в прототипе', () => {
    const expected = [-65.902235, 63.356244, 213.390549, 28.482320, 27.097260, 19.528915, 21.435101, 20.881410, 837.464439]
    const sums = expected.map(() => 0)
    unfolded.forEach((value, i) => {
      sums[i % STRIDE]! += value * ((Math.floor(i / STRIDE) % WEIGHTS) + 1)
    })
    sums.forEach((sum, i) => expect(sum / room.indices.length).toBeCloseTo(expected[i]!, PRECISION))
  })

  it('одинаковых вершин не остаётся', () => {
    const bits = new Uint32Array(room.vertices.buffer)
    const unique = new Set<string>()
    for (let i = 0; i < bits.length; i += STRIDE) unique.add(bits.subarray(i, i + STRIDE).join())
    expect(unique.size).toBe(room.vertices.length / STRIDE)
    expect(unique.size).toBeLessThan(room.indices.length / 2)
  })

  it('группы идут подряд и вмещают свои вершины', () => {
    let previous = 0
    for (const { start, end, lo, hi } of room.groups) {
      expect(start).toBe(previous)
      expect(end).toBeGreaterThan(start)
      previous = end
      const isInside = [0, 1, 2].every((axis) => {
        for (let i = start * STRIDE + axis; i < end * STRIDE; i += STRIDE) {
          const value = unfolded[i]!
          if (value < Math.fround(lo[axis]!) || value > Math.fround(hi[axis]!)) return false
        }
        return true
      })
      expect(isInside).toBe(true)
    }
    expect(previous * STRIDE).toBe(unfolded.length)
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
