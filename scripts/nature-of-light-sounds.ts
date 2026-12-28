// Запасные файлы звуков «Природы света» из того же синтеза, что и на сайте. Запуск: npx tsx scripts/nature-of-light-sounds.ts <папка для WAV>
// Как получить из них MP3 — nature-of-light/sounds/SOURCES.md
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NATURE_OF_LIGHT_SOUNDS } from '../apps/web/src/entities/intro-theme/nature-of-light/sounds/synthesis'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите папку для WAV')

mkdirSync(OUTPUT, { recursive: true })
for (const [name, make] of Object.entries(NATURE_OF_LIGHT_SOUNDS)) writeFileSync(join(OUTPUT, `${name}.wav`), new Uint8Array(make()))
