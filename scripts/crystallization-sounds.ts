// Звук интро «Кристаллизация»: синтез без чужих записей. Запуск: npx tsx scripts/crystallization-sounds.ts <файл.wav>
// Моменты берутся из timing.ts и crystals.ts; как получить MP3 — crystallization/SOURCES.md
import { writeFileSync } from 'node:fs'
import { createCrystals } from '../apps/web/src/entities/intro-theme/crystallization/crystals'
import { DROP, DURATION, smooth, THROUGH } from '../apps/web/src/entities/intro-theme/crystallization/timing'

const OUTPUT = process.argv[2]
if (!OUTPUT) throw new Error('Укажите файл WAV')
const RATE = 44_100
const TAU = 2 * Math.PI
const LENGTH = Math.round(DURATION * RATE)
const END = DURATION - 0.06
const PEAK = 0.5
// Ля мажор без терции внизу: спокойно и прозрачно
const SCALE = [880, 987.77, 1318.51, 1479.98, 1760, 1975.53, 2637.02]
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
// Стеклянный тон: негармонические обертоны и мягкая атака
const glass = (t: number, f: number, decay: number) => (t < 0 ? 0 : smooth(0, 0.012, t) * (
  Math.sin(TAU * f * t) * Math.exp(-t / decay) + 0.35 * Math.sin(TAU * f * 2.756 * t) * Math.exp(-t / (decay * 0.4)) + 0.1 * Math.sin(TAU * f * 5.404 * t) * Math.exp(-t / (decay * 0.15))))
// Капля: короткий тон, который быстро поднимается, и тихий всплеск
const drop = (t: number) => (t < 0 ? 0 : smooth(0, 0.003, t) * Math.exp(-t / 0.05) * Math.sin(TAU * (620 * t + 2600 * t * t)))
const chimes = createCrystals().map(({ at, from, radius }, i) => ({ at: from + 0.12 + (i % 3) * 0.05, pan: at[0] / 9, note: SCALE[(i * 3) % SCALE.length]! * (radius > 1 ? 0.5 : 1), gain: 0.035 + 0.05 * Math.min(1, radius / 1.9) }))
const FINAL = [440, 659.26, 880, 1318.51]
function channel(seed: number, side: number): Float64Array {
  const noise = createNoise(seed)
  const [room, air, airLow, sweep, sweepLow] = Array.from({ length: 5 }, lowpass) as ReturnType<typeof lowpass>[]
  const out = new Float64Array(LENGTH)
  for (let i = 0; i < LENGTH; i++) {
    const t = i / RATE
    const white = noise()
    const present = smooth(0, 0.5, t) * (1 - smooth(6.8, END, t))
    const hum = 0.05 * present * (Math.sin(TAU * 110 * t + side) + 0.5 * Math.sin(TAU * (164.8 + side * 0.3) * t) + 0.35 * Math.sin(TAU * (220.4 - side * 0.4) * t) * smooth(1.6, 3.5, t))
    const breath = room!(white, 260) * 0.35 * present
    const shimmer = (air!(white, 7000) - airLow!(white, 4200)) * 0.035 * smooth(1.8, 3, t) * (1 - smooth(4.6, 5.6, t))
    const move = smooth(4.7, 5.7, t) * (1 - smooth(6.1, 7.5, t))
    const cutoff = 380 + 700 * move
    const swell = (sweep!(white, cutoff) - sweepLow!(white, 120)) * 0.42 * move * (1 + side * 0.35 * Math.sin((t - 5) * 1.6))
    const splash = 0.34 * drop(t - DROP.impact) + 0.13 * drop((t - DROP.impact - 0.13) * 1.25)
    const growth = chimes.reduce((all, { at, pan, note, gain }) => all + gain * (1 + side * pan * 0.7) * (glass(t - at, note, 0.55) + 0.3 * glass(t - at - 0.19 - side * 0.02, note, 0.5)), 0)
    const final = FINAL.reduce((all, note, k) => all + (0.085 / (1 + k * 0.4)) * glass(t - THROUGH.from + 0.1 - k * 0.055, note * (1 + side * 0.0008), 0.7), 0)
    out[i] = (hum + breath + shimmer + swell + splash + growth + final) * (1 - smooth(END - 0.5, END, t))
  }
  return out
}
const sides = [channel(11, -1), channel(29, 1)]
const peak = Math.max(...sides.map((data) => data.reduce((top, value) => Math.max(top, Math.abs(value)), 0)))
const wav = Buffer.alloc(44 + LENGTH * 4)
wav.write('RIFF', 0)
wav.writeUInt32LE(36 + LENGTH * 4, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(2, 22)
wav.writeUInt32LE(RATE, 24)
wav.writeUInt32LE(RATE * 4, 28)
wav.writeUInt16LE(4, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(LENGTH * 4, 40)
for (let i = 0; i < LENGTH; i++) sides.forEach((data, k) => wav.writeInt16LE(Math.round((data[i]! / peak) * PEAK * 32767), 44 + i * 4 + k * 2))
writeFileSync(OUTPUT, wav)
