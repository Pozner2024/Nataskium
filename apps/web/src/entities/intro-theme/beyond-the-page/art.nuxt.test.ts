import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadArt, readLetters } from './art'
import { usedLetters } from './letters'

const FILE = resolve('src/entities/intro-theme/beyond-the-page/art/letters.bin')
const { hasWeakGraphics, loadImage } = vi.hoisted(() => ({ hasWeakGraphics: vi.fn(), loadImage: vi.fn() }))
vi.mock('../stage/weakGraphics', () => ({ hasWeakGraphics }))
vi.mock('../stage/loadImage', () => ({ loadImage }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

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

describe('«За пределами страницы»: фоновые карты', () => {
  it.each([false, true])('облегчённые карты только для слабого GPU ($isWeak)', async (isWeak) => {
    hasWeakGraphics.mockReturnValue(isWeak)
    loadImage.mockResolvedValue({})
    const bytes = await readFile(FILE)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }))
    await loadArt(new AbortController().signal)
    const urls = loadImage.mock.calls.map(([url]) => url)
    expect(urls).toHaveLength(8)
    expect(urls.filter((url) => /(?:around|front)-phone\.webp/.test(url))).toHaveLength(isWeak ? 2 : 0)
    expect(urls.filter((url) => /(?:around|front)\.webp/.test(url))).toHaveLength(isWeak ? 0 : 2)
  })
})
