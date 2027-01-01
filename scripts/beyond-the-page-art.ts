// Файлы сцены «За пределами страницы»: npx tsx scripts/beyond-the-page-art.ts <папка прототипа> <папка темы>
// Исходники: art/ — комната и сетки букв из Blender, материалы Poly Haven; pack/dump.json — страницы и тиснение, отпечатанные src/print.ts
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const [prototype, output] = process.argv.slice(2)
if (!prototype || !output) throw new Error('Укажите папку прототипа и папку темы')
const from = (file: string) => join(resolve(prototype), file)
const to = (file: string) => join(resolve(output), file)
const readJson = async (file: string): Promise<unknown> => JSON.parse(await readFile(from(file), 'utf8'))

type Shape = [vertices: number[], indices: number[]]
type Printed = { phrase: string; index: number; side: string; distance: number; y: number; size: number }
type Dump = { print: string; stamp: string; titles: string; glyph: number; printed: Printed[]; rings: { text: string; edges: number[] }[] }

const TILES = { wood: 1024, cloth: 512, weave: 512 }
const TILE_WEBP = { quality: 72, effort: 6 }
const TEXT_WEBP = { quality: 70, effort: 6 }
const SHAPE_NUMBERS = 6
// Точка — три int16, нормаль — три int8 и пустой байт
const VERTEX_BYTES = 10
const round = (x: number, digits = 4) => Number(x.toFixed(digits))
const decode = (url: string) => Buffer.from(url.split(',')[1]!, 'base64')

function packShapes(shapes: Shape[]): Buffer {
  const vertices = shapes.map(([numbers]) => {
    const count = numbers.length / SHAPE_NUMBERS
    const part = Buffer.alloc(count * VERTEX_BYTES)
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        part.writeInt16LE(numbers[i * SHAPE_NUMBERS + k]!, i * VERTEX_BYTES + k * 2)
        part.writeInt8(numbers[i * SHAPE_NUMBERS + 3 + k]!, i * VERTEX_BYTES + 6 + k)
      }
    }
    return part
  })
  return Buffer.concat([...vertices, Buffer.from(Uint16Array.from(shapes.flatMap(([, indices]) => indices)).buffer)])
}

await mkdir(to('art'), { recursive: true })
const dump = await readJson('pack/dump.json') as Dump
const near = await readJson('art/letters.json') as Record<string, Shape>
const far = await readJson('art/letters-far.json') as Record<string, Shape>
const chars = [...new Set(dump.rings.flatMap(({ text }) => [...text]))].filter((char) => char !== ' ').sort()
const shapes = chars.flatMap((char) => [near[char]!, far[char]!])
await writeFile(to('art/letters.bin'), packShapes(shapes))
await writeFile(to('layout.json'), JSON.stringify({
  glyph: round(dump.glyph, 5),
  lines: dump.rings.map(({ text, edges }) => ({ text, edges: edges.map((x) => round(x)) })),
  printed: dump.printed.map(({ phrase, index, side, distance, y, size }) => ({
    line: dump.rings.findIndex(({ text }) => text === phrase), order: index, side, distance: round(distance), y: round(y), size: round(size),
  })),
  letters: chars,
  shapes: shapes.map(([vertices, indices]) => [vertices.length / SHAPE_NUMBERS, indices.length]),
  pattern: (await readJson('art/targets.json') as number[][]).map(([x, y, size]) => [round(x!), round(y!), round(size!)]),
  path: await readJson('art/path.json'),
}) + '\n')
for (const name of ['print', 'stamp', 'titles'] as const) await sharp(decode(dump[name])).greyscale().webp(TEXT_WEBP).toFile(to(`art/${name}.webp`))
for (const [name, width] of Object.entries(TILES)) await sharp(from(`art/${name}.webp`)).resize(width).webp(TILE_WEBP).toFile(to(`art/${name}.webp`))
for (const name of ['around', 'front']) await writeFile(to(`art/${name}.webp`), await readFile(from(`art/${name}.webp`)))

// Лёгкие фоновые карты: печать, тиснение, дерево и геометрия остаются прежними.
for (const [name, width] of [['around', 768], ['front', 1280]] as const) {
  await sharp(to(`art/${name}.webp`)).resize(width).webp(TILE_WEBP).toFile(to(`art/${name}-phone.webp`))
}
