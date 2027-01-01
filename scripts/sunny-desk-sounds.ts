// Звуки «Солнечного стола»: npx tsx scripts/sunny-desk-sounds.ts <папка>
// intro.mp3 — запасной файл из того же синтеза, что и на сайте, select.mp3 — выбор ответа. Нужен Docker с образом hyperframes-lab
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { SUNNY_DESK_SOUNDS } from '../apps/web/src/entities/intro-theme/sunny-desk/sounds'
import { createFoley, createStereo, finish, RATE } from '../apps/web/src/entities/intro-theme/synthesis/foley'
import { toWav } from '../apps/web/src/entities/intro-theme/synthesis/wav'

if (!process.argv[2]) throw new Error('Укажите папку для MP3')
const OUTPUT = resolve(process.argv[2])
const SELECT_SEED = 20_261
const SELECT_SECONDS = 0.16
const SELECT_PEAK = 0.8
const SELECT_FADE_IN = 0.001
const SELECT_FADE_OUT = 0.03
const user = `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`

function save(name: string, wav: ArrayBuffer, bitrate: string) {
  execFileSync('docker', [
    'run', '--rm', '-i', '--network', 'none', '--user', user, '-v', `${OUTPUT}:/out`,
    '--entrypoint', 'ffmpeg', 'hyperframes-lab:latest', '-v', 'error', '-y', '-f', 'wav', '-i', '-',
    '-c:a', 'libmp3lame', '-b:a', bitrate, `/out/${name}.mp3`,
  ], { input: Buffer.from(wav) })
}

// Подушечка пальца о тёплое дерево
function makeSelect(): ArrayBuffer {
  const out = createStereo(SELECT_SECONDS)
  createFoley(SELECT_SEED).addHit(out, {
    at: 0.004, gain: 1, pan: 0, attack: 0.002,
    bursts: [{ hz: 700, q: 0.9, decay: 0.024, gain: 1 }, { hz: 1900, q: 0.9, decay: 0.008, gain: 0.25 }],
    modes: [{ hz: 294, decay: 0.03, gain: 0.55 }, { hz: 741, decay: 0.018, gain: 0.15 }],
  })
  finish(out, SELECT_PEAK, SELECT_FADE_IN, SELECT_FADE_OUT)
  return toWav([out[0]], RATE)
}

mkdirSync(OUTPUT, { recursive: true })
save('intro', SUNNY_DESK_SOUNDS.intro(), '96k')
save('select', makeSelect(), '64k')
