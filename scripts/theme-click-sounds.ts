// Звуки выбора ответа для шести тем: синтез без чужих записей.
// Запуск: npx tsx scripts/theme-click-sounds.ts <папка>, затем каждый WAV — в MP3 (команда в SOURCES.md темы)
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beyondThePageClick, crystallizationClick, cubeClick, natureOfLightClick, sandsOfTimeClick, universeClick } from '../apps/web/src/entities/intro-theme/synthesis/clicks'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите папку для WAV')
const CLICKS = {
  'nature-of-light': natureOfLightClick,
  cube: cubeClick,
  'sands-of-time': sandsOfTimeClick,
  crystallization: crystallizationClick,
  universe: universeClick,
  'beyond-the-page': beyondThePageClick,
}

mkdirSync(OUTPUT, { recursive: true })
for (const [name, make] of Object.entries(CLICKS)) writeFileSync(join(OUTPUT, `${name}.wav`), new Uint8Array(make()))
