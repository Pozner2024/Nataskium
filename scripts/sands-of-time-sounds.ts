// Звук интро «Пески времени»: синтез без чужих записей. Запуск: npx tsx scripts/sands-of-time-sounds.ts <файл.wav>
// Моменты берутся из timing.ts; как получить MP3 — sands-of-time/SOURCES.md
import { writeFileSync } from 'node:fs'
import { SMOKE } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/score'
import { DURATION, HANDOFF_SECONDS, MORPHS, PARTING, smooth } from '../apps/web/src/entities/intro-theme/sands-of-time/grains/timing'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите файл WAV')
const TAU = 2 * Math.PI
const RATE = 44_100
// Сцена в конце интро обрывает звук, поэтому он затихает чуть раньше
const SILENCE_SECONDS = 0.08
const END = DURATION - SILENCE_SECONDS
const FINAL_FADE_SECONDS = 0.42
const PEAK = 0.5
const LENGTH = Math.round(DURATION * RATE)
// По мягкому низкому тону на эпоху: ре, ля, си, фа-диез, затем возвращение
const ACCENTS = [146.83, 220, 246.94, 185]
const FINAL = [293.66, 440, 587.33]

function createNoise(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 31 - 1
  }
}

function lowpass() {
  let value = 0
  return (input: number, cutoff: number) => (value += (input - value) * (1 - Math.exp((-TAU * cutoff) / RATE)))
}

const bell = (time: number, frequency: number, decay: number) => (time < 0 ? 0 : smooth(0, 0.05, time) * (
  Math.sin(TAU * frequency * time) * Math.exp(-time / decay)
  + 0.3 * Math.sin(TAU * frequency * 2.01 * time) * Math.exp(-time / (decay * 0.5))
  + 0.07 * Math.sin(TAU * frequency * 3.98 * time) * Math.exp(-time / (decay * 0.22))))

function channel(seed: number, detune: number): Float64Array {
  const noise = createNoise(seed)
  const spark = createNoise(seed + 77)
  const [bright, softer, low, body, deep, grain, steam] = Array.from({ length: 7 }, lowpass) as [ReturnType<typeof lowpass>, ReturnType<typeof lowpass>, ReturnType<typeof lowpass>, ReturnType<typeof lowpass>, ReturnType<typeof lowpass>, ReturnType<typeof lowpass>, ReturnType<typeof lowpass>]
  const out = new Float64Array(LENGTH)
  let tick = 0
  for (let i = 0; i < LENGTH; i++) {
    const t = i / RATE
    const white = noise()
    // Шорох песка: верх шума без свиста, поверх — редкие отдельные песчинки
    const high = softer(bright(white, 6200), 6200)
    const hiss = high - low(high, 1500)
    if (Math.abs(spark()) > 0.9985) tick = 1
    tick *= 0.985
    const grains = grain(tick * white, 5200)
    const pour = (1 - smooth(0.9, 1.7, t)) * smooth(0, 0.25, t)
    const change = MORPHS.reduce((sum, { from, until }) => {
      const middle = from + (until - from) * 0.45
      return sum + smooth(from - 0.1, middle, t) * (1 - smooth(middle, until + 0.15, t))
    }, 0)
    const parting = smooth(PARTING.from - 0.2, PARTING.from + 0.25, t) * (1 - smooth(PARTING.from + 0.25, END, t))
    const sand = hiss * (0.26 * pour + 0.4 * change + 0.42 * parting) + grains * (0.4 * pour + 0.22 * change)
    // Мягкий объёмный вздох под превращениями и волной
    const breath = body(white, 260 + 260 * change + 340 * parting) * (0.35 * change + 0.8 * parting)
    // Течение времени: низкие голоса медленно дышат
    const hold = smooth(0, 1.4, t) * (1 - smooth(HANDOFF_SECONDS - 0.4, END, t))
    const drone = deep(
      Math.sin(TAU * (73.42 + detune) * t) * 0.9
      + Math.sin(TAU * (110 - detune) * t) * 0.5 * (0.8 + 0.2 * Math.sin(TAU * 0.21 * t))
      + Math.sin(TAU * (146.83 + detune * 2) * t) * 0.28 * smooth(1.5, 4, t)
      + Math.sin(TAU * (220.2 + detune) * t) * 0.14 * smooth(4, 6.6, t), 900) * hold
    const accents = ACCENTS.reduce((sum, frequency, era) => sum + bell(t - (MORPHS[era]!.until - 0.3), frequency + detune, 0.75), 0)
    const final = FINAL.reduce((sum, frequency, k) => sum + bell(t - HANDOFF_SECONDS + 0.05 - k * 0.07, frequency + detune, 0.24) / (1 + k * 0.6), 0)
    // Паровоз тихо пыхтит в такт клубам дыма
    const chuff = steam(white, 850) * Array.from({ length: SMOKE.puffs }, (_, k) => t - SMOKE.from - k * SMOKE.every)
      .reduce((sum, since) => sum + (since < 0 ? 0 : smooth(0, 0.03, since) * Math.exp(-since / 0.055)), 0)
    out[i] = chuff * 0.5 + sand * 0.85 + breath * 0.9 + drone * 0.17 + accents * 0.2 + final * 0.13
  }
  return out
}

// Отзвук музейного зала
function room(dry: Float64Array, spread: number): Float64Array {
  const out = Float64Array.from(dry)
  for (const [milliseconds, feedback] of [[53, 0.74], [67, 0.72], [83, 0.69], [101, 0.66]] as const) {
    const line = new Float64Array(Math.round(((milliseconds + spread) / 1000) * RATE))
    let dark = 0
    for (let i = 0; i < dry.length; i++) {
      const at = i % line.length
      dark += (line[at]! - dark) * 0.3
      line[at] = dry[i]! + dark * feedback
      out[i]! += dark * 0.15
    }
  }
  return out
}

const channels = [room(channel(11, 0.11), 0), room(channel(29, -0.13), 2.3)]
const highest = channels.reduce((top, samples) => samples.reduce((max, v) => Math.max(max, Math.abs(v)), top), 0)
const file = Buffer.alloc(44 + LENGTH * 4)
file.write('RIFF', 0)
file.writeUInt32LE(file.length - 8, 4)
file.write('WAVEfmt ', 8)
file.writeUInt32LE(16, 16)
file.writeUInt16LE(1, 20)
file.writeUInt16LE(2, 22)
file.writeUInt32LE(RATE, 24)
file.writeUInt32LE(RATE * 4, 28)
file.writeUInt16LE(4, 32)
file.writeUInt16LE(16, 34)
file.write('data', 36)
file.writeUInt32LE(LENGTH * 4, 40)
let power = 0
for (let i = 0; i < LENGTH; i++) {
  const fade = smooth(0, 0.03, i / RATE) * (1 - smooth(END - FINAL_FADE_SECONDS, END, i / RATE))
  channels.forEach((samples, side) => {
    const value = (samples[i]! / highest) * PEAK * fade
    power += value * value
    file.writeInt16LE(Math.round(value * 32767), 44 + i * 4 + side * 2)
  })
}
writeFileSync(OUTPUT, file)
console.log(`${(LENGTH / RATE).toFixed(2)} с, пик ${(20 * Math.log10(PEAK)).toFixed(1)} дБ, RMS ${(10 * Math.log10(power / LENGTH / 2)).toFixed(1)} дБ`)
