// Запасные файлы звуков «Механики» из того же синтеза, что и на сайте. Запуск: npx tsx scripts/mechanics-sounds.ts <папка для WAV>
// Затем WAV переводятся в MP3, команда — в SOURCES.md темы
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MECHANICS_SOUNDS } from '../apps/web/src/entities/intro-theme/mechanics/sounds/synthesis'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите папку для WAV')

mkdirSync(OUTPUT, { recursive: true })
for (const [name, make] of Object.entries(MECHANICS_SOUNDS)) writeFileSync(join(OUTPUT, `${name}.wav`), new Uint8Array(make()))
