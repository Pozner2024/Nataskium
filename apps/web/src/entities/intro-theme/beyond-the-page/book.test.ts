import { describe, expect, it } from 'vitest'
import { buildBook, onPage } from './book'
import { motion } from './motion'
import { MATERIAL, STRIDE } from './sheet'

const TABLE_TOP = -0.047
const MOMENTS = [0, 1.6, 1.9, 2.2, 2.5, 2.8, motion.book.settled]
const heights = (vertices: number[]) => vertices.filter((_, i) => i % STRIDE === 2)

describe('«За пределами страницы»: книга', () => {
  it.each(MOMENTS)('%s с: сетка целая, книга не проваливается в стол', (seconds) => {
    const { vertices, indices } = buildBook(seconds)
    expect(vertices.every(Number.isFinite)).toBe(true)
    expect(Math.min(...heights(vertices))).toBeGreaterThanOrEqual(TABLE_TOP - 0.001)
    const count = vertices.length / STRIDE
    for (const triangles of Object.values(indices)) expect(Math.max(...triangles)).toBeLessThan(count)
  })

  it('листы появляются только с началом раскрытия', () => {
    const pages = (seconds: number) => buildBook(seconds).indices[MATERIAL.page]!.length
    expect(pages(motion.book.from + 0.1)).toBeGreaterThan(pages(0))
  })

  it('прошлая книга, переставленная в новую позу, совпадает с собранной заново', () => {
    const [before, after] = [2, 2.4]
    expect(buildBook(after, buildBook(before))).toMatchObject({ vertices: buildBook(after).vertices, indices: buildBook(after).indices })
  })

  it('после раскрытия книга неподвижна', () => {
    const [settled, later] = [motion.book.settled, motion.duration].map((seconds) => buildBook(seconds).vertices)
    settled!.forEach((x, i) => expect(x).toBeCloseTo(later![i]!, 3))
  })

  it.each(['left', 'right'] as const)('%s страница: буква лежит лицом вверх, строка идёт слева направо', (side) => {
    const { place, line, up, normal } = onPage(side, 1.1, 0.4, motion.book.settled)
    expect(side === 'left' ? place[0] < 0 : place[0] > 0).toBe(true)
    expect(line[0]).toBeGreaterThan(0.8)
    expect(up[1]).toBeGreaterThan(0.99)
    expect(normal[2]).toBeGreaterThan(0.8)
  })
})
