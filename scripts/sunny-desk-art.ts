// Текстуры «Солнечного стола»: npx tsx scripts/sunny-desk-art.ts <папка прототипа sunny-desk-realism> <папка art>
import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const [source, output] = process.argv.slice(2)
if (!source || !output) throw new Error('Укажите папку прототипа и папку для картинок')
const from = (file: string) => join(resolve(source), file)
const to = (file: string) => join(resolve(output), file)
// Размер в точках у small прежний: в конце интро телефон видит только четверть ширины озера, и уменьшение было бы заметно
const SMALL_WEBP = { quality: 75, effort: 5 }

await mkdir(resolve(output), { recursive: true })
await copyFile(from('room.webp'), to('room-full.webp'))
await copyFile(from('alpine-lake.webp'), to('lake-full.webp'))
await copyFile(from('leaves.webp'), to('leaves.webp'))
await sharp(from('room.webp')).webp(SMALL_WEBP).toFile(to('room-small.webp'))
await sharp(from('alpine-lake.webp')).webp(SMALL_WEBP).toFile(to('lake-small.webp'))
