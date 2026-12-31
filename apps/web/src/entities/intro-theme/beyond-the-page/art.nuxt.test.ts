import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readLetters } from './art'
import { usedLetters } from './letters'

const FILE = resolve('src/entities/intro-theme/beyond-the-page/art/letters.bin')

describe('«За пределами страницы»: сетки букв', () => {
  it('в файле есть каждая буква интро, подробная и упрощённая', async () => {
    const bytes = await readFile(FILE)
    const letters = readLetters(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    for (const char of usedLetters) {
      const { near, far } = letters.get(char)!
      for (const { vertices, indices } of [near, far]) {
        expect(indices.length).toBeGreaterThan(0)
        expect(indices.reduce((top, i) => Math.max(top, i), 0)).toBeLessThan(vertices.length / 6)
        expect(vertices.every((x) => Math.abs(x) < 2)).toBe(true)
      }
      expect(far.indices.length).toBeLessThan(near.indices.length)
    }
  })
})
