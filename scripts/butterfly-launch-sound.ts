// Звук взлёта бабочек перед результатом: npx tsx scripts/butterfly-launch-sound.ts [папка для launch.mp3]
// Шелест крыльев синтезирован, фраза пиццикато собрана из нот Kenney Music Jingles (CC0). Нужен Docker с образом hyperframes-lab
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { clamp, createRandom, smooth, TAU } from '../apps/web/src/entities/intro-theme/butterfly/math'

type Note = { at: number; from: number; length: number; pitch: number; gain: number }
type Stereo = [Float64Array, Float64Array]

const SAMPLES = fileURLToPath(new URL('../.claude/design/butterfly/studio/audio-source/', import.meta.url))
const OUTPUT = resolve(process.argv[2] ?? fileURLToPath(new URL('../apps/web/src/entities/intro-theme/butterfly/', import.meta.url)))
const RATE = 32_000
const DURATION = 3.05
const LENGTH = Math.round(DURATION * RATE)
const SEED = 7_431
const FADE_IN = 0.06
// Карточка результата появляется с 1,4 до 2,5 с: звук к ней уже уходит
const FADE_OUT = { from: 1.4, to: 3.02 }
const RUSTLE_RMS = 0.022
const MELODY_PEAK = 0.045

// Как в reactions.ts: задержки launchDelay и темп взмахов из ascent. При правке взлёта менять вместе
const FIGURES = 12
const LEFT_PAGE_FIGURES = 6
const launchDelay = (index: number) =>
  (Math.floor((index % LEFT_PAGE_FIGURES) / 2) * 340 + ((index * 71) % 213) + (index >= LEFT_PAGE_FIGURES ? 74 : 0)) / 1000
const beatAt = (index: number, elapsed: number) => elapsed * (19.8 + (index % 5) * 1.14) + 0.51 * (Math.sin(elapsed * 6.7 + index) - Math.sin(index))

// Те же обработка и отзвук, что у фраз в intro.mp3. Ре — фа-диез — ля — ре: ля и верхнее ре подняты из соль
const NOTE_FILTER = 'atempo=0.61,lowpass=f=2450,highpass=f=100'
const NOTES: Note[] = [
  { at: 0.34, from: 0, length: 0.19, pitch: 1, gain: 0.72 },
  { at: 0.66, from: 0.385, length: 0.19, pitch: 1, gain: 0.82 },
  { at: 0.98, from: 0.575, length: 0.6, pitch: 2 ** (2 / 12), gain: 0.9 },
  { at: 1.32, from: 0.575, length: 0.7, pitch: 2 ** (7 / 12), gain: 0.62 },
]
const ECHOES = [[0, 1, false], [0.081, 0.2, true], [0.153, 0.17, false], [0.246, 0.14, true], [0.39, 0.1, false], [0.57, 0.075, true], [0.84, 0.04, false]] as const

function ffmpeg(args: string[], input?: Buffer): Buffer {
  const user = `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`
  return execFileSync('docker', [
    'run', '--rm', '-i', '--network', 'none', '--user', user, '-v', `${SAMPLES}:/in:ro`, '-v', `${OUTPUT}:/out`,
    '--entrypoint', 'ffmpeg', 'hyperframes-lab:latest', '-v', 'error', '-y', ...args,
  ], { input, maxBuffer: 1 << 26 })
}

function lowpass(cutoff: number) {
  const k = 1 - Math.exp((-TAU * cutoff) / RATE)
  let value = 0
  return (input: number) => (value += (input - value) * k)
}

const silence = (): Stereo => [new Float64Array(LENGTH), new Float64Array(LENGTH)]

// Крыло шуршит, пока движется: два коротких взмаха на оборот, раскрытие тише
function addWing(index: number, out: Stereo) {
  const random = createRandom(SEED + index * 977)
  const noise = () => random() * 2 - 1
  const [smoothOne, smoothTwo, body, crackle, soften] = [lowpass(3000 + 260 * (index % 4)), lowpass(4200), lowpass(750 + 60 * (index % 5)), lowpass(3600), lowpass(160)]
  const row = Math.floor((index % LEFT_PAGE_FIGURES) / 2)
  const flight = 1.15 + 1.04 * (0.2 + 0.3 * row) + 0.075 * (index % 3)
  const pan = (index < LEFT_PAGE_FIGURES ? 0.28 : 0.6) + 0.14 * (index % 2)
  const first = Math.round(launchDelay(index) * RATE)
  let grain = 0
  for (let i = first; i < LENGTH; i++) {
    const elapsed = (i - first) / RATE
    const t = elapsed / flight
    if (t >= 1) return
    const speed = Math.sin(beatAt(index, elapsed))
    const flap = Math.abs(speed) ** 3.2 * (speed > 0 ? 1 : 0.55)
    const white = noise()
    const soft = smoothTwo(smoothOne(white))
    // Редкие песчинки шума — складки бумаги
    if (random() > 0.9988) grain = 1
    grain *= 0.988
    const paper = soft - body(soft) + 0.45 * crackle(soften(grain) * white)
    const level = smooth(elapsed / 0.2) * (1 - smooth((t - 0.55) / 0.45)) * (0.12 + 0.88 * flap)
    out[0][i]! += paper * level * Math.cos((pan * Math.PI) / 2)
    out[1][i]! += paper * level * Math.sin((pan * Math.PI) / 2)
  }
}

function addNote({ at, from, length, pitch, gain }: Note, sample: Float32Array, out: Stereo) {
  const count = Math.round((length / pitch) * RATE)
  for (const [delay, volume, isSwapped] of ECHOES) {
    const start = Math.round((at + delay) * RATE)
    for (let i = 0; i < count && start + i < LENGTH; i++) {
      const place = from * RATE + i * pitch
      const whole = Math.floor(place)
      const value = (sample[whole] ?? 0) + ((sample[whole + 1] ?? 0) - (sample[whole] ?? 0)) * (place - whole)
      const envelope = smooth(i / RATE / 0.008) * (1 - smooth((i / count - 0.55) / 0.45))
      out[isSwapped ? 0 : 1][start + i]! += value * envelope * volume * gain
      out[isSwapped ? 1 : 0][start + i]! += value * envelope * volume * gain * 0.8
    }
  }
}

const peakOf = (sound: Stereo) => sound.reduce((top, side) => side.reduce((most, value) => Math.max(most, Math.abs(value)), top), 0)
// Громкость самой густой части шелеста
const denseRms = ([left, right]: Stereo) => {
  const [from, to] = [Math.round(0.6 * RATE), Math.round(1.4 * RATE)]
  let power = 0
  for (let i = from; i < to; i++) power += left[i]! ** 2 + right[i]! ** 2
  return Math.sqrt(power / (to - from) / 2)
}

const raw = ffmpeg(['-i', '/in/jingles_PIZZI10.ogg', '-af', NOTE_FILTER, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'])
const sample = new Float32Array(Uint8Array.from(raw).buffer)
const rustle = silence()
const melody = silence()
for (let index = 0; index < FIGURES; index++) addWing(index, rustle)
for (const note of NOTES) addNote(note, sample, melody)
const rustleGain = RUSTLE_RMS / denseRms(rustle)
const melodyGain = MELODY_PEAK / peakOf(melody)
const mixed = new Float32Array(LENGTH * 2)
for (let i = 0; i < LENGTH; i++) {
  const t = i / RATE
  const fade = smooth(t / FADE_IN) * (1 - smooth(clamp((t - FADE_OUT.from) / (FADE_OUT.to - FADE_OUT.from))))
  for (const side of [0, 1] as const) mixed[i * 2 + side] = (rustle[side][i]! * rustleGain + melody[side][i]! * melodyGain) * fade
}
ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '/out/launch.mp3'], Buffer.from(mixed.buffer))
