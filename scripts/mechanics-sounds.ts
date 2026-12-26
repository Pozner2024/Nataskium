// Звуки темы интро «Механика»: синтез без чужих записей. Запуск: node scripts/mechanics-sounds.ts <папка для WAV>
// Затем WAV переводятся в MP3, команда — в SOURCES.md темы
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { EVENTS, stateAt } from '../apps/web/src/entities/intro-theme/mechanics/motion.ts'

const OUTPUT = process.argv[2] ?? ''
if (!OUTPUT) throw new Error('Укажите папку для WAV: node scripts/mechanics-sounds.ts /tmp/mechanics-sounds')
const TAU = 2 * Math.PI
const ATTACK_SECONDS = 0.0006
const FADE_SECONDS = 0.012

// Колебание тела: частота, доля громкости, время затухания в e раз
type Mode = [frequency: number, level: number, decay: number]
type Hit = { at?: number; modes: Mode[]; noise?: number; noiseDecay?: number; attack?: number }

function createNoise(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 31 - 1
  }
}

function hits(seconds: number, rate: number, list: Hit[]): Float64Array {
  const samples = new Float64Array(Math.round(seconds * rate))
  const noise = createNoise(7)
  for (const { at = 0, modes, noise: noiseLevel = 0, noiseDecay = 0.003, attack = ATTACK_SECONDS } of list) {
    let smoothed = 0
    for (let index = Math.round(at * rate); index < samples.length; index++) {
      const time = index / rate - at
      let value = 0
      for (const [frequency, level, decay] of modes) value += level * Math.sin(TAU * frequency * time) * Math.exp(-time / decay)
      smoothed += (noise() - smoothed) * 0.45
      value += noiseLevel * smoothed * Math.exp(-time / noiseDecay)
      samples[index]! += value * Math.min(1, time / attack)
    }
  }
  return samples
}

// Полосовой фильтр второго порядка с меняющейся частотой
function createBand(rate: number) {
  let low = 0
  let band = 0
  return (input: number, frequency: number, damping: number) => {
    const step = 2 * Math.sin((Math.PI * frequency) / rate)
    low += step * band
    band += step * (input - low - damping * band)
    return band
  }
}

// Качение стали по стеклу: шум, который становится громче и выше со скоростью, и лёгкая неровность раз в оборот
function roll(rate: number): Float64Array {
  const duration = EVENTS.leverHit - EVENTS.release
  const samples = new Float64Array(Math.round(duration * rate))
  const noise = createNoise(41)
  const body = createBand(rate)
  const glass = createBand(rate)
  for (let index = 0; index < samples.length; index++) {
    const time = index / rate
    const speed = time / duration
    const turn = stateAt(EVENTS.release + time).roller.angle
    const wobble = 0.82 + 0.13 * Math.cos(turn) + 0.05 * Math.cos(3 * turn + 0.7)
    const input = noise()
    const rumble = body(input, 170 + 330 * speed, 0.7)
    const ring = glass(input, 950 + 900 * speed, 0.28)
    samples[index] = (rumble + 0.22 * ring) * wobble * speed ** 1.15
  }
  return samples
}

function write(name: string, rate: number, samples: Float64Array, peak: number) {
  const fade = Math.round(FADE_SECONDS * rate)
  let highest = 0
  for (const value of samples) highest = Math.max(highest, Math.abs(value))
  const file = Buffer.alloc(44 + samples.length * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(file.length - 8, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(samples.length * 2, 40)
  let energy = 0
  samples.forEach((sample, index) => {
    const value = (sample / highest) * peak * Math.min(1, (samples.length - 1 - index) / fade)
    energy += value * value
    file.writeInt16LE(Math.round(value * 32767), 44 + index * 2)
  })
  writeFileSync(join(OUTPUT, `${name}.wav`), file)
  const decibels = (value: number) => (20 * Math.log10(value)).toFixed(1)
  console.log(`${name}: ${(samples.length / rate).toFixed(2)} с, ${file.length} байт, пик ${decibels(peak)} дБ, среднее ${decibels(Math.sqrt(energy / samples.length))} дБ`)
}

const STEEL: Mode[] = [[2140, 1, 0.05], [3390, 0.62, 0.036], [5230, 0.34, 0.022], [7480, 0.16, 0.012]]
const CLICK: Mode[] = [[1420, 1, 0.009], [2650, 0.6, 0.006], [4180, 0.3, 0.004]]

mkdirSync(OUTPUT, { recursive: true })
write('roll', 16_000, roll(16_000), 0.6)
write('lever', 22_050, hits(0.42, 22_050, [
  { modes: [[232, 1, 0.07], [415, 0.7, 0.055], [905, 0.42, 0.034], [1730, 0.2, 0.02]], noise: 0.5 },
  { at: EVENTS.leverStop - EVENTS.leverHit, modes: [[180, 0.45, 0.04], [540, 0.22, 0.02]], noise: 0.18 },
]), 0.65)
// Удар проходит по ряду: второй щелчок почти сразу за первым
write('strike', 32_000, hits(0.34, 32_000, [
  { modes: STEEL, noise: 0.5, noiseDecay: 0.0016 },
  { at: 0.0035, modes: STEEL.map(([frequency, level, decay]): Mode => [frequency * 1.013, level * 0.55, decay]) },
]), 0.6)
write('switch', 22_050, hits(0.11, 22_050, [{ modes: CLICK, noise: 0.5 }, { at: 0.024, modes: CLICK.map(([f, l, d]): Mode => [f * 0.82, l * 0.6, d]), noise: 0.25 }]), 0.55)
// Мягкий аккорд без резкой атаки: появляется карточка задания
write('card', 16_000, hits(1.5, 16_000, [
  { modes: [[392, 1, 0.42], [587.3, 0.6, 0.36], [784, 0.3, 0.26]], attack: 0.05 },
  { at: 0.12, modes: [[1174.7, 0.22, 0.24]], attack: 0.03 },
]), 0.5)
write('select', 22_050, hits(0.07, 22_050, [{ modes: [[1180, 1, 0.008], [2360, 0.3, 0.005]], noise: 0.25 }]), 0.5)
write('correct', 22_050, hits(0.6, 22_050, [
  { modes: [[659.3, 1, 0.11], [1318.5, 0.25, 0.06]], attack: 0.004 },
  { at: 0.11, modes: [[987.8, 0.9, 0.13], [1975.5, 0.18, 0.06]], attack: 0.004 },
]), 0.5)
write('wrong', 22_050, hits(0.28, 22_050, [{ modes: [[174, 1, 0.06], [261, 0.45, 0.04]], noise: 0.15, attack: 0.003 }]), 0.55)
