// Снимки света построек для интро «Пески времени»: npx tsx scripts/sands-of-time-light.ts [постройка …], без имён — все
// Запускать после правки построек (shapes.ts), дюн, камеры или света (light.ts)
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { cameraAt } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/camera'
import { capture } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/film'
import { photograph } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/light'
import { buildMonument, MONUMENTS, type Monument } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/shapes'
import { GROUND, nearDunes } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/terrain'

const OUTPUT = fileURLToPath(new URL('../apps/web/src/entities/intro-theme/sands-of-time/grains/', import.meta.url))
const [WIDTH, HEIGHT] = [1152, 648]
// Свет считается втрое плотнее и усредняется: иначе желобки колонн и тени идут лесенкой
const DENSITY = 3
const QUALITY = { width: WIDTH * DENSITY, height: HEIGHT * DENSITY, sun: 8, sky: 48, sunMap: 3072, skyMap: 512 }
// Боковой свет разделяет камни и грани на теневой стороне; у храма там целый ряд колонн
const FILLS: Partial<Record<Monument, number>> = { pyramid: 0.35, temple: 0.6, castle: 0.45, locomotive: 0.45 }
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

const wanted = process.argv.slice(2)
const unknown = wanted.filter((name) => !MONUMENTS.some((monument) => monument === name))
if (unknown.length) throw new Error(`Нет таких построек: ${unknown.join(', ')}. Есть: ${MONUMENTS.join(', ')}`)
const ground = nearDunes(GROUND.columns, GROUND.rows)
const view = cameraAt(0)
for (const name of MONUMENTS.filter((monument) => !wanted.length || wanted.includes(monument))) {
  const solid = buildMonument(name)
  const quality = { ...QUALITY, fill: FILLS[name] }
  const { colors } = photograph(solid, ground, view, quality)
  const { pixels } = capture(solid, ground, view, quality)
  const sums = new Float64Array(WIDTH * HEIGHT * 3)
  const hits = new Uint8Array(WIDTH * HEIGHT)
  pixels.forEach((pixel, i) => {
    const row = Math.floor((QUALITY.height - 1 - Math.floor(pixel / QUALITY.width)) / DENSITY)
    const target = row * WIDTH + Math.floor((pixel % QUALITY.width) / DENSITY)
    for (let channel = 0; channel < 3; channel++) sums[target * 3 + channel]! += colors[i * 3 + channel]!
    hits[target]!++
  })
  const image = Buffer.alloc(sums.length)
  sums.forEach((sum, i) => { image[i] = Math.round(sum / (hits[Math.floor(i / 3)] || 1)) })
  spreadEdges(image, hits.map((count) => Math.min(1, count)), WIDTH)
  const { size } = await sharp(image, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }).webp({ quality: WEBP_QUALITY, effort: 6 }).toFile(`${OUTPUT}light-${name}.webp`)
  console.log(`light-${name}.webp: ${Math.round(size / 1000)} КБ`)
}
