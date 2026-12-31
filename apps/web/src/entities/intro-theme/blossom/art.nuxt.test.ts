import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadArt } from './art'

describe('«Цветение»: загрузка картинок', () => {
  const images: FakeImage[] = []
  let decode: () => Promise<void>

  class FakeImage {
    src = ''
    removeAttribute = vi.fn()
    decode = () => decode()

    constructor() {
      images.push(this)
    }
  }

  beforeEach(() => {
    images.length = 0
    decode = async () => {}
    vi.stubGlobal('Image', FakeImage)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('загружает все картинки нужного размера', async () => {
    const art = await loadArt('small', new AbortController().signal)
    expect(Object.keys(art).sort()).toEqual(['bark', 'coast', 'dusk', 'marble', 'petals', 'plaster'])
    // Размер меняется только у моря и заката, остальное — один файл
    const { coast, dusk, ...shared } = art
    for (const [name, image] of Object.entries({ coast, dusk })) expect(image.src).toContain(`${name}-small`)
    for (const [name, image] of Object.entries(shared)) expect(image.src).toContain(`${name}.webp`)
  })

  it('отмена обрывает загрузку всех картинок', async () => {
    const rejections: (() => void)[] = []
    decode = () => new Promise((_, reject) => rejections.push(() => reject(new Error('прервано'))))
    const abort = new AbortController()
    const result = loadArt('full', abort.signal)
    abort.abort()
    rejections.forEach((reject) => reject())
    await expect(result).rejects.toBe(abort.signal.reason)
    images.forEach((image) => expect(image.removeAttribute).toHaveBeenCalledWith('src'))
  })

  it('уже отменённая загрузка не начинается', async () => {
    await expect(loadArt('full', AbortSignal.abort())).rejects.toThrow()
    expect(images).toHaveLength(0)
  })
})
