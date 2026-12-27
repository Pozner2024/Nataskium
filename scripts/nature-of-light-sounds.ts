// Звуки темы интро «Природа света»: синтез без чужих записей. Запуск: npx tsx scripts/nature-of-light-sounds.ts <папка>
// Пишет WAV; как получить из них MP3 — nature-of-light/sounds/SOURCES.md
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { EVENTS } from '../apps/web/src/entities/intro-theme/nature-of-light/motion'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите папку для файлов')
const TAU = 2 * Math.PI
const RATE = 32_000
const FADE_SECONDS = 0.08
// Ре мажор с большой септимой и ноной: по голосу на каждый цвет спектра
const CHORD = [146.83, 220, 293.66, 369.99, 440, 554.37, 659.26]
const WHITE = 293.66

type Draw = (time: number, index: number) => number

const smooth = (a: number, b: number, v: number) => {
  const s = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return s * s * (3 - 2 * s)
}

function createNoise(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 31 - 1
  }
}

// Воздух: шум через два фильтра низких частот минус самый низ
function createAir(seed: number) {
  const noise = createNoise(seed)
  let a = 0, b = 0, low = 0
  return (cutoff: number) => {
    const k = 1 - Math.exp((-TAU * cutoff) / RATE)
    a += (noise() - a) * k
    b += (a - b) * k
    low += (b - low) * 0.02
    return b - low
  }
}

// Мягкий отзвук комнаты: четыре задержки с обратной связью и затуханием верха
function room(dry: Float64Array, wet: number): Float64Array {
  const out = Float64Array.from(dry)
  for (const [milliseconds, feedback] of [[43, 0.72], [57, 0.69], [71, 0.66], [89, 0.62]] as const) {
    const size = Math.round((milliseconds / 1000) * RATE)
    const line = new Float64Array(size)
    let dark = 0
    for (let i = 0; i < dry.length; i++) {
      const back = line[i % size]!
      dark += (back - dark) * 0.35
      line[i % size] = dry[i]! + dark * feedback
      out[i]! += dark * wet
    }
  }
  return out
}

function write(name: string, seconds: number, peak: number, draw: Draw, wet = 0.2) {
  const dry = new Float64Array(Math.round(seconds * RATE))
  for (let i = 0; i < dry.length; i++) dry[i] = draw(i / RATE, i)
  const samples = room(dry, wet)
  const highest = samples.reduce((top, v) => Math.max(top, Math.abs(v)), 0)
  const file = Buffer.alloc(44 + samples.length * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(file.length - 8, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(RATE, 24)
  file.writeUInt32LE(RATE * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((v, i) => file.writeInt16LE(Math.round((v / highest) * peak * Math.min(1, (samples.length - 1 - i) / (FADE_SECONDS * RATE)) * 32767), 44 + i * 2))
  writeFileSync(join(OUTPUT, `${name}.wav`), file)
  console.log(`${name}: ${seconds.toFixed(2)} с, ${Math.round(file.length / 1024)} КБ, пик ${(20 * Math.log10(peak)).toFixed(1)} дБ`)
}

// Стекло: негармоничные обертоны, верхние тихие и короткие, атака мягкая
const glass = (time: number, frequency: number, attack = 0.014) => (time < 0 ? 0 : smooth(0, attack, time) * (
  Math.sin(TAU * frequency * time) * Math.exp(-time / 0.5)
  + 0.28 * Math.sin(TAU * frequency * 2.32 * time) * Math.exp(-time / 0.2)
  + 0.06 * Math.sin(TAU * frequency * 4.25 * time) * Math.exp(-time / 0.07)))

// Голос аккорда: два чуть расстроенных тона дышат сами
const voice = (phase: number, time: number, i: number) => Math.sin(phase) + 0.5 * Math.sin(phase * 1.0025 + i) + 0.12 * Math.sin(2 * phase + time)

mkdirSync(OUTPUT, { recursive: true })

const beamAir = createAir(11)
write('beam', 2, 0.16, (t) => smooth(0, 0.8, t) * (1 - smooth(0.9, 2, t)) * (beamAir(700) * 2.4 + 0.22 * Math.sin(TAU * 293.66 * t) + 0.1 * Math.sin(TAU * 440 * t)))
write('mirror', 2, 0.2, (t) => glass(t, 880))
write('prism', 2, 0.2, (t) => glass(t, 739.99) + 0.5 * glass(t - 0.07, 1108.73))

const merge = EVENTS.secondOut - EVENTS.lensIn
const open = EVENTS.lensIn - EVENTS.prismOut
// Веер раскрывается — голоса вступают снизу вверх, от красного к фиолетовому
write('spectrum', open + 1, 0.34, (t) => CHORD.reduce((sum, f, i) => {
  const from = i * (open * 0.11)
  return sum + voice(TAU * f * t, t, i) * smooth(from, from + 0.9, t) / (1 + i * 0.22)
}, 0) * (1 - smooth(open, open + 0.95, t)))

// Линза сводит цвета — голоса съезжаются в один тон
const phases = CHORD.map(() => 0)
write('merge', merge + 2.1, 0.34, (t) => {
  const s = smooth(0.2, merge, t)
  const sum = CHORD.reduce((total, f, i) => {
    phases[i]! += (TAU * f * (WHITE / f) ** s) / RATE
    return total + voice(phases[i]!, t, i) * (i === 2 ? 1 + 1.6 * s : 1 - s) / (1 + i * 0.22)
  }, 0)
  return sum * smooth(0, 0.95, t) * (1 - smooth(merge + 0.3, merge + 2.05, t))
})

const breath = createAir(23)
const swell = EVENTS.white - EVENTS.glow
write('bloom', swell + 1.7, 0.26, (t) => smooth(0, swell * 0.8, t) * (1 - smooth(swell * 0.8, swell + 1.65, t))
  * (breath(420 + 500 * smooth(0, swell, t)) * 2.6 + 0.16 * Math.sin(TAU * 146.83 * t) + 0.16 * Math.sin(TAU * 293.66 * t) + 0.08 * Math.sin(TAU * 440 * t)))

// Смена вопроса: почти неслышный перелив, чтобы не отвлекать от задания. Чистые низкие тоны без звона, вступают мягко
const RUN = [220, 293.66, 329.63, 369.99, 440]
const hum = (time: number, frequency: number) => (time < 0 ? 0 : smooth(0, 0.16, time) * Math.exp(-time / 0.4) * Math.sin(TAU * frequency * time))
const ripple = (notes: number[]): Draw => (t) => notes.reduce((sum, f, i) => sum + hum(t - i * 0.15, f), 0)
write('swap-forward', 1.9, 0.03, ripple(RUN))
write('swap-back', 1.9, 0.03, ripple([...RUN].reverse()))
