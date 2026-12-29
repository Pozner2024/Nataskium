// Картинки и модели книг для интро «Бабочка»: npx tsx scripts/butterfly-art.ts <папка прототипа butterfly-return>
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp, { type Sharp, type WebpOptions } from 'sharp'
import { type Models, packModels } from '../apps/web/src/entities/intro-theme/butterfly/room/models'

type Size = 'full' | 'small'
type Picture = { file: string; width?: Partial<Record<Size, number>>; prepare?: (image: Sharp, size: Size) => Promise<Sharp>; webp: Record<Size, WebpOptions | 'copy'> }

const SCENE = fileURLToPath(new URL('../apps/web/src/entities/intro-theme/butterfly/', import.meta.url))
const MODELS_PREFIX = 'const models='
const SMALL_WIDTH = 1024
// Округление теней сдвигает их не больше чем на 2–3 уровня из 255, а файл выходит вдвое меньше
const SHADOW_STEP = { full: 4, small: 6 }
// Цвет края под прозрачностью: иначе сжатие и мип-уровни подмешают к крылу чёрный
const EDGE_PASSES = 12
// Почти прозрачные точки края уже потемнели: их цвет тоже берётся у соседей
const EDGE_ALPHA = 40
const lossless = { lossless: true, exact: true }

const fromPixels = (data: Buffer, { width, height, channels }: { width: number; height: number; channels: 1 | 2 | 3 | 4 }) =>
  sharp(data, { raw: { width, height, channels } })

// Три независимые карты теней в R, G и B: WebP с потерями смешал бы их через общий цвет
async function roundShadows(image: Sharp, size: Size): Promise<Sharp> {
  const step = SHADOW_STEP[size]
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
  return fromPixels(data.map((value) => Math.min(255, Math.round(value / step) * step)) as Buffer, info)
}

async function spreadEdges(image: Sharp): Promise<Sharp> {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const isFilled = Uint8Array.from({ length: info.width * info.height }, (_, i) => (data[i * 4 + 3]! >= EDGE_ALPHA ? 1 : 0))
  for (let pass = 0; pass < EDGE_PASSES; pass++) {
    const before = isFilled.slice()
    for (let i = 0; i < before.length; i++) {
      if (before[i]) continue
      const source = [i - 1, i + 1, i - info.width, i + info.width].find((near) => before[near])
      if (source === undefined) continue
      data.copyWithin(i * 4, source * 4, source * 4 + 3)
      isFilled[i] = 1
    }
  }
  return fromPixels(data, info)
}

const PICTURES: Record<string, Picture> = {
  garden: { file: 'garden.png', webp: { full: { quality: 71 }, small: { quality: 68 } } },
  wings: { file: 'wings.png', prepare: spreadEdges, webp: { full: { quality: 75, alphaQuality: 70, exact: true }, small: { quality: 74, alphaQuality: 50, exact: true } } },
  materials: { file: 'materials.png', webp: { full: { quality: 68 }, small: { quality: 58 } } },
  books: { file: 'books.png', webp: { full: { quality: 66 }, small: { quality: 58 } } },
  ambient: { file: 'ambient.png', width: { small: 960 }, prepare: roundShadows, webp: { full: lossless, small: lossless } },
  textbook: { file: 'textbook.png', prepare: async (image) => image.removeAlpha(), webp: { full: { quality: 82 }, small: { quality: 80 } } },
  sprites: { file: 'butterfly-sprites.webp', width: { small: 672 }, prepare: spreadEdges, webp: { full: 'copy', small: { quality: 80, alphaQuality: 80, exact: true } } },
}

async function encode(source: string, name: string, size: Size): Promise<number> {
  const { file, width, prepare, webp } = PICTURES[name]!
  const target = join(SCENE, 'art', `${name}-${size}.webp`)
  const options = webp[size]
  if (options === 'copy') {
    await copyFile(join(source, file), target)
    return (await stat(target)).size
  }
  const original = sharp(join(source, file))
  const limit = width?.[size] ?? (size === 'small' ? SMALL_WIDTH : undefined)
  const resized = limit ? sharp(await original.resize({ width: limit, withoutEnlargement: true }).png().toBuffer()) : original
  const image = prepare ? await prepare(resized, size) : resized
  const { size: bytes } = await image.webp({ effort: 5, ...options }).toFile(target)
  return bytes
}

// Карта номеров бабочек: одна на оба размера, без уменьшения
async function saveMask(source: string): Promise<number> {
  const { size } = await sharp(join(source, 'book-sprite-mask.png')).webp({ effort: 5, ...lossless }).toFile(join(SCENE, 'art', 'mask.webp'))
  return size
}

async function saveModels(source: string) {
  const text = await readFile(join(source, 'models.js'), 'utf8')
  const { cover, coverFar } = JSON.parse(text.slice(text.indexOf(MODELS_PREFIX) + MODELS_PREFIX.length)) as Models
  await writeFile(join(SCENE, 'room', 'models.bin'), packModels({ cover, coverFar }))
}

const folder = process.argv[2]
if (!folder) throw new Error('Укажите папку прототипа: npx tsx scripts/butterfly-art.ts .claude/design/butterfly/studio/butterfly-return')
const source = resolve(folder)
await mkdir(join(SCENE, 'art'), { recursive: true })
await saveModels(source)
const maskBytes = await saveMask(source)
console.log(`mask.webp: ${Math.round(maskBytes / 1000)} КБ`)
for (const size of ['full', 'small'] as const) {
  let total = maskBytes
  for (const name of Object.keys(PICTURES)) {
    const bytes = await encode(source, name, size)
    total += bytes
    console.log(`${name}-${size}.webp: ${Math.round(bytes / 1000)} КБ`)
  }
  console.log(`${size}: ${(total / 1_000_000).toFixed(2)} МБ`)
}
