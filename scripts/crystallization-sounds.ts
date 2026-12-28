// Запасные файлы звуков «Кристаллизации» из того же синтеза, что и на сайте. Запуск: npx tsx scripts/crystallization-sounds.ts <папка для WAV>
// Как получить MP3 — crystallization/SOURCES.md
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CRYSTALLIZATION_SOUNDS } from '../apps/web/src/entities/intro-theme/crystallization/sounds'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите папку для WAV')

mkdirSync(OUTPUT, { recursive: true })
for (const [name, make] of Object.entries(CRYSTALLIZATION_SOUNDS)) writeFileSync(join(OUTPUT, `${name}.wav`), new Uint8Array(make()))
