// Текстуры «Цветения»: npx tsx scripts/blossom-art.ts <папка прототипа blossom> <папка art>
import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const [source, output] = process.argv.slice(2)
if (!source || !output) throw new Error('Укажите папку прототипа и папку для картинок')
const from = (file: string) => join(resolve(source), file)
const to = (file: string) => join(resolve(output), file)
// Размер в точках у small прежний: в конце интро телефон видит только четверть ширины заката, и уменьшение было бы заметно
const SMALL_WEBP = { quality: 75, effort: 5 }

await mkdir(resolve(output), { recursive: true })
await copyFile(from('coast.webp'), to('coast-full.webp'))
await copyFile(from('dusk.webp'), to('dusk-full.webp'))
await copyFile(from('blossom.webp'), to('petals.webp'))
await copyFile(from('canopy.webp'), to('canopy.webp'))
await sharp(from('coast.webp')).webp(SMALL_WEBP).toFile(to('coast-small.webp'))
await sharp(from('dusk.webp')).webp(SMALL_WEBP).toFile(to('dusk-small.webp'))
