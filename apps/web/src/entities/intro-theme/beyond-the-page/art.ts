// Картинки и сетки букв. Страницы и тиснение отпечатаны заранее: шрифт браузеру не нужен
import { loadImage } from '../stage/loadImage'
import { hasWeakGraphics } from '../stage/weakGraphics'
import around from './art/around.webp'
import aroundPhone from './art/around-phone.webp'
import cloth from './art/cloth.webp'
import front from './art/front.webp'
import frontPhone from './art/front-phone.webp'
import lettersUrl from './art/letters.bin?url'
import print from './art/print.webp'
import stamp from './art/stamp.webp'
import titles from './art/titles.webp'
import weave from './art/weave.webp'
import wood from './art/wood.webp'
import layout from './layout.json'

const PICTURES = { around, front, wood, cloth, weave, print, stamp, titles }
export type PictureName = keyof typeof PICTURES
// Точка и нормаль, шесть чисел на вершину
export type Shape = { vertices: Float32Array<ArrayBuffer>; indices: Uint16Array<ArrayBuffer> }
export type Letterform = { near: Shape; far: Shape }
export type Art = { pictures: Record<PictureName, HTMLImageElement>; letters: Map<string, Letterform> }

// Формат letters.bin — в scripts/beyond-the-page-art.ts
const VERTEX_BYTES = 10
const POINT_UNITS = 2000
const NORMAL_UNITS = 100

export function readLetters(data: ArrayBuffer): Map<string, Letterform> {
  const view = new DataView(data)
  let vertexAt = 0
  let indexAt = layout.shapes.reduce((sum, [count]) => sum + count! * VERTEX_BYTES, 0)
  const shapes = layout.shapes.map(([count, indexCount]): Shape => {
    const vertices = new Float32Array(count! * 6)
    for (let i = 0; i < count!; i++, vertexAt += VERTEX_BYTES) {
      for (let k = 0; k < 3; k++) {
        vertices[i * 6 + k] = view.getInt16(vertexAt + k * 2, true) / POINT_UNITS
        vertices[i * 6 + 3 + k] = view.getInt8(vertexAt + 6 + k) / NORMAL_UNITS
      }
    }
    const indices = new Uint16Array(indexCount!)
    for (let i = 0; i < indexCount!; i++, indexAt += 2) indices[i] = view.getUint16(indexAt, true)
    return { vertices, indices }
  })
  return new Map(layout.letters.map((char, i) => [char, { near: shapes[i * 2]!, far: shapes[i * 2 + 1]! }]))
}

async function loadLetters(signal: AbortSignal) {
  const response = await fetch(lettersUrl, { signal })
  if (!response.ok) throw new Error('Буквы не загрузились')
  return readLetters(await response.arrayBuffer())
}

export async function loadArt(signal: AbortSignal): Promise<Art> {
  signal.throwIfAborted()
  const pictures = hasWeakGraphics() ? { ...PICTURES, around: aroundPhone, front: frontPhone } : PICTURES
  const names = Object.keys(pictures) as PictureName[]
  const [letters, ...images] = await Promise.all([loadLetters(signal), ...names.map((name) => loadImage(pictures[name], signal))])
  return { letters, pictures: Object.fromEntries(names.map((name, i) => [name, images[i]])) as Art['pictures'] }
}
