// Звуки выбора ответа для шести тем: синтез без чужих записей.
// Запуск: npx tsx scripts/theme-click-sounds.ts <папка>, затем каждый WAV — в MP3 (команда в SOURCES.md темы)
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUTPUT_DIR = process.argv[2]
if (!OUTPUT_DIR) throw new Error('Укажите папку для WAV')
const TAU = 2 * Math.PI
const RATE = 44_100
const FADE_SAMPLES = 0.02 * RATE
const PITCH_GLIDE_SECONDS = 0.05
const LOUDNESS_WINDOW = Math.round(0.05 * RATE)
const MAX_FILTER_HZ = 9000
const MAX_PEAK = 0.9
// Громкость общего звука выбора (nataskium/sounds/select.mp3): новые звучат не громче и не тише него
const TARGET_LOUDNESS = 0.3818670410086851

type Envelope = (time: number) => number
type Tone = { from: number; to?: number; gain: number; attack: number; decay: number; at?: number }
type Noise = { cutoff: (time: number) => number; q: number; gain?: number; envelope: Envelope; at?: number }

let state = 0
function random(): number {
  state = (state * 1664525 + 1013904223) % 2 ** 32
  return state / 2 ** 31 - 1
}

const strike = (time: number, attack: number, decay: number) =>
  time < attack ? time / attack : Math.exp(-(time - attack) / decay)
const bump = (time: number, center: number, width: number) => Math.exp(-(((time - center) / width) ** 2))

function addTone(out: Float64Array, { from, to = from, gain, attack, decay, at = 0 }: Tone): void {
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const time = i / RATE - at
    if (time < 0) continue
    phase += (TAU * (to + (from - to) * Math.exp(-time / PITCH_GLIDE_SECONDS))) / RATE
    out[i]! += gain * Math.sin(phase) * strike(time, attack, decay)
  }
}

function addNoise(out: Float64Array, { cutoff, q, gain = 1, envelope, at = 0 }: Noise): void {
  let low = 0
  let band = 0
  for (let i = 0; i < out.length; i++) {
    const time = i / RATE - at
    if (time < 0) continue
    const step = 2 * Math.sin((Math.PI * Math.min(cutoff(time), MAX_FILTER_HZ)) / RATE)
    const white = random()
    low += step * band
    band += step * (white - low - band / q)
    out[i]! += gain * band * envelope(time)
  }
}

// seed — начальное состояние шума (для звуков без шума не важно): с ним файлы совпадают с утверждёнными на прослушивании
const SOUNDS: Record<string, { seconds: number; seed: number; draw: (out: Float64Array) => void }> = {
  // Двойной отблеск вверх
  'nature-of-light': { seconds: 0.5, seed: 7, draw: (out) => {
    addTone(out, { from: 1568, gain: 0.8, attack: 0.004, decay: 0.07 })
    addTone(out, { from: 2349, gain: 0.8, attack: 0.004, decay: 0.1, at: 0.045 })
    addTone(out, { from: 4699, gain: 0.18, attack: 0.002, decay: 0.06, at: 0.045 })
  } },
  // Глухой щелчок грани
  cube: { seconds: 0.2, seed: 3202799972, draw: (out) => {
    addNoise(out, { cutoff: () => 1500, q: 3, envelope: time => strike(time, 0.0005, 0.009) })
    addTone(out, { from: 300, to: 180, gain: 0.55, attack: 0.001, decay: 0.03 })
  } },
  // Шорох песка
  'sands-of-time': { seconds: 0.35, seed: 3282126600, draw: (out) => {
    addNoise(out, { cutoff: time => 5200 - 6000 * time, q: 1.1, envelope: time => strike(time, 0.03, 0.07) * (0.75 + 0.25 * Math.abs(random())) })
  } },
  // Тонкий звон
  crystallization: { seconds: 0.9, seed: 1421391358, draw: (out) => {
    addTone(out, { from: 1976, gain: 1, attack: 0.002, decay: 0.16 })
    addTone(out, { from: 1976 * 2.32, gain: 0.4, attack: 0.002, decay: 0.1 })
    addTone(out, { from: 1976 * 4.25, gain: 0.2, attack: 0.002, decay: 0.05 })
  } },
  // Мягкий подъём с одним эхом
  universe: { seconds: 0.8, seed: 1421391358, draw: (out) => {
    for (const [at, gain] of [[0, 1], [0.17, 0.3]] as const) {
      addTone(out, { from: 262, to: 392, gain, attack: 0.02, decay: 0.1, at })
      addTone(out, { from: 785, gain: gain * 0.15, attack: 0.03, decay: 0.1, at })
    }
  } },
  // Короткий шелест страницы и касание
  'beyond-the-page': { seconds: 0.3, seed: 3058308806, draw: (out) => {
    addNoise(out, { cutoff: time => 3200 - 5000 * time, q: 0.8, envelope: time => bump(time, 0.045, 0.028) })
    addNoise(out, { cutoff: () => 900, q: 1.5, gain: 0.8, at: 0.09, envelope: time => strike(time, 0.002, 0.018) })
  } },
}

function loudness(samples: Float64Array): number {
  const step = Math.floor(LOUDNESS_WINDOW / 4)
  let loudest = 0
  for (let start = 0; start + LOUDNESS_WINDOW / 4 < samples.length; start += step) {
    const energy = samples.subarray(start, start + LOUDNESS_WINDOW).reduce((sum, value) => sum + value * value, 0)
    loudest = Math.max(loudest, Math.sqrt(energy / LOUDNESS_WINDOW))
  }
  return loudest
}

function toWav(samples: Float64Array, gain: number): Buffer {
  const data = Buffer.alloc(samples.length * 2)
  samples.forEach((value, i) => data.writeInt16LE(Math.round(value * gain * 32767), i * 2))
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(RATE, 24)
  header.writeUInt32LE(RATE * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

for (const [theme, { seconds, seed, draw }] of Object.entries(SOUNDS)) {
  state = seed
  const samples = new Float64Array(Math.round(seconds * RATE))
  draw(samples)
  for (let i = 0; i < FADE_SAMPLES; i++) samples[samples.length - 1 - i]! *= i / FADE_SAMPLES
  const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  const gain = Math.min(TARGET_LOUDNESS / loudness(samples), MAX_PEAK / peak)
  writeFileSync(join(OUTPUT_DIR, `${theme}.wav`), toWav(samples, gain))
}
