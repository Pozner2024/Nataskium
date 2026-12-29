// Снимки света построек для интро «Пески времени»: npx tsx scripts/sands-of-time-light.ts
// Запускать после правки построек (shapes.ts), дюн, камеры или света (light.ts)
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { cameraAt } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/camera'
import { capture } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/film'
import { photograph } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/light'
import { buildMonument, MONUMENTS } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/shapes'
import { GROUND, nearDunes } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/terrain'

const OUTPUT = fileURLToPath(new URL('../apps/web/src/entities/intro-theme/sands-of-time/grains/', import.meta.url))
const QUALITY = { width: 1152, height: 648, sun: 6, sky: 32, sunMap: 1024, skyMap: 256 }
const WEBP_QUALITY = 80
// Кромка вокруг постройки: сжатие и меньший кадр телефона не подмешают к её краю пустой фон
const EDGE_PASSES = 12

function spreadEdges(pixels: Buffer, isFilled: Uint8Array, width: number) {
  for (let pass = 0; pass < EDGE_PASSES; pass++) {
    const before = isFilled.slice()
    for (let i = 0; i < before.length; i++) {
      if (before[i]) continue
      const source = [i - 1, i + 1, i - width, i + width].find((near) => before[near])
      if (source === undefined) continue
      pixels.copyWithin(i * 3, source * 3, source * 3 + 3)
      isFilled[i] = 1
    }
  }
}

const { width, height } = QUALITY
const ground = nearDunes(GROUND.columns, GROUND.rows)
const view = cameraAt(0)
for (const name of MONUMENTS) {
  const solid = buildMonument(name)
  const { colors } = photograph(solid, ground, view, QUALITY)
  const { pixels } = capture(solid, ground, view, QUALITY)
  const image = Buffer.alloc(width * height * 3)
  const isFilled = new Uint8Array(width * height)
  pixels.forEach((pixel, i) => {
    const target = (height - 1 - Math.floor(pixel / width)) * width + (pixel % width)
    image.set(colors.subarray(i * 3, i * 3 + 3), target * 3)
    isFilled[target] = 1
  })
  spreadEdges(image, isFilled, width)
  const { size } = await sharp(image, { raw: { width, height, channels: 3 } }).webp({ quality: WEBP_QUALITY, effort: 6 }).toFile(`${OUTPUT}light-${name}.webp`)
  console.log(`light-${name}.webp: ${Math.round(size / 1000)} КБ`)
}
