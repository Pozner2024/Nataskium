// Текстуры «Цветения»: npx tsx scripts/blossom-art.ts <папка прототипа blossom> <папка снимков из Blender> <папка art>
import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const [prototype, renders, output] = process.argv.slice(2)
if (!prototype || !renders || !output) throw new Error('Укажите папку прототипа, папку снимков и папку для картинок')
const drawn = (file: string) => join(resolve(prototype), file)
const rendered = (file: string) => join(resolve(renders), file)
const to = (file: string) => join(resolve(output), file)
// Размер в точках у small прежний: в конце интро телефон видит только четверть ширины заката, и уменьшение было бы заметно
const SMALL_WEBP = { quality: 75, effort: 5 }
const SEA_WIDTH = { full: 4096, small: 2048 }
const TILE_SIZE = 512
const MIDDLE_GREY = 128

// Шейдер умножает цвет камня и дерева на плитку, поэтому средняя яркость у всех одна
async function saveTile(file: string, name: string, contrast: number) {
  const tile = sharp(rendered(file)).greyscale().resize(TILE_SIZE, TILE_SIZE)
  const { channels } = await sharp(await tile.toBuffer()).stats()
  const { mean, stdev } = channels[0]!
  const gain = contrast / stdev
  await sharp(await tile.toBuffer()).linear(gain, MIDDLE_GREY - mean * gain).webp({ quality: 80, effort: 6 }).toFile(to(name))
}

await mkdir(resolve(output), { recursive: true })
await copyFile(drawn('dusk.webp'), to('dusk-full.webp'))
await copyFile(drawn('blossom.webp'), to('petals.webp'))
await sharp(drawn('dusk.webp')).webp(SMALL_WEBP).toFile(to('dusk-small.webp'))
await sharp(rendered('sea.webp')).resize(SEA_WIDTH.full).webp({ quality: 82, effort: 6 }).toFile(to('coast-full.webp'))
await sharp(rendered('sea.webp')).resize(SEA_WIDTH.small).webp({ quality: 78, effort: 6 }).toFile(to('coast-small.webp'))
await sharp(rendered('marble.webp')).webp({ quality: 80, effort: 6 }).toFile(to('marble.webp'))
await saveTile('plaster.webp', 'plaster.webp', 18)
await saveTile('bark.webp', 'bark.webp', 34)
