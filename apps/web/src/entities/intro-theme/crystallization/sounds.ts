// Звуки темы интро «Кристаллизация»: синтез без чужих записей. Моменты берутся из timing.ts и crystals.ts
import { crystallizationClick } from '../synthesis/clicks'
import type { SoundMakers } from '../synthesis/serveSounds'
import { createNoise, peakOf, toWav } from '../synthesis/wav'
import { createCrystals } from './crystals'
import { DROP, DURATION, smooth, THROUGH } from './timing'

const RATE = 44_100
const TAU = 2 * Math.PI
const LENGTH = Math.round(DURATION * RATE)
const END = DURATION - 0.06
const PEAK = 0.5
const ATTACK_SECONDS = 0.012
// Дальше тон тише −78 дБ от своего начала: считать его незачем
const AUDIBLE_DECAYS = 9
// Ля мажор без терции внизу: спокойно и прозрачно
const SCALE = [880, 987.77, 1318.51, 1479.98, 1760, 1975.53, 2637.02]
const FINAL = [440, 659.26, 880, 1318.51]
// Негармонические обертоны стекла: частота, доля громкости, доля времени затухания
const PARTIALS = [[1, 1, 1], [2.756, 0.35, 0.4], [5.404, 0.1, 0.15]] as const

type Chime = { at: number; pan: number; note: number; gain: number }

function lowpass() {
  let value = 0
  return (input: number, cutoff: number) => (value += (input - value) * (1 - Math.exp((-TAU * cutoff) / RATE)))
}

// Капля: короткий тон, который быстро поднимается, и тихий всплеск
const drop = (t: number) => (t < 0 ? 0 : smooth(0, 0.003, t) * Math.exp(-t / 0.05) * Math.sin(TAU * (620 * t + 2600 * t * t)))

// Стеклянный тон. Затухающее колебание считается поворотом вектора: Math.sin и Math.exp на каждый отсчёт в 8 раз медленнее
function ring(out: Float64Array, at: number, note: number, decay: number, level: number): void {
  const first = Math.max(0, Math.ceil(at * RATE))
  const start = first / RATE - at
  const attackEnd = first + Math.ceil(ATTACK_SECONDS * RATE)
  for (const [ratio, share, shorter] of PARTIALS) {
    const fall = decay * shorter
    const speed = TAU * note * ratio
    const damping = Math.exp(-1 / (RATE * fall))
    const cos = damping * Math.cos(speed / RATE)
    const sin = damping * Math.sin(speed / RATE)
    const amplitude = level * share * Math.exp(-start / fall)
    let x = amplitude * Math.cos(speed * start)
    let y = amplitude * Math.sin(speed * start)
    const last = Math.min(LENGTH, first + Math.ceil(RATE * fall * AUDIBLE_DECAYS))
    for (let i = first; i < last; i++) {
      out[i]! += i < attackEnd ? y * smooth(0, ATTACK_SECONDS, i / RATE - at) : y
      const next = x * cos - y * sin
      y = x * sin + y * cos
      x = next
    }
  }
}

function channel(chimes: Chime[], seed: number, side: number): Float64Array {
  const noise = createNoise(seed)
  const [room, air, airLow, sweep, sweepLow] = [lowpass(), lowpass(), lowpass(), lowpass(), lowpass()]
  const out = new Float64Array(LENGTH)
  for (const { at, pan, note, gain } of chimes) {
    const level = gain * (1 + side * pan * 0.7)
    ring(out, at, note, 0.55, level)
    ring(out, at + 0.19 + side * 0.02, note, 0.5, level * 0.3)
  }
  FINAL.forEach((note, k) => ring(out, THROUGH.from - 0.1 + k * 0.055, note * (1 + side * 0.0008), 0.7, 0.085 / (1 + k * 0.4)))
  for (let i = 0; i < LENGTH; i++) {
    const t = i / RATE
    const white = noise()
    const present = smooth(0, 0.5, t) * (1 - smooth(6.8, END, t))
    const hum = 0.05 * present * (Math.sin(TAU * 110 * t + side) + 0.5 * Math.sin(TAU * (164.8 + side * 0.3) * t) + 0.35 * Math.sin(TAU * (220.4 - side * 0.4) * t) * smooth(1.6, 3.5, t))
    const breath = room(white, 260) * 0.35 * present
    const shimmer = (air(white, 7000) - airLow(white, 4200)) * 0.035 * smooth(1.8, 3, t) * (1 - smooth(4.6, 5.6, t))
    const move = smooth(4.7, 5.7, t) * (1 - smooth(6.1, 7.5, t))
    const swell = (sweep(white, 380 + 700 * move) - sweepLow(white, 120)) * 0.42 * move * (1 + side * 0.35 * Math.sin((t - 5) * 1.6))
    const splash = 0.34 * drop(t - DROP.impact) + 0.13 * drop((t - DROP.impact - 0.13) * 1.25)
    out[i] = (hum + breath + shimmer + swell + splash + out[i]!) * (1 - smooth(END - 0.5, END, t))
  }
  return out
}

function intro(): ArrayBuffer {
  const chimes = createCrystals().map(({ at, from, radius }, i) => ({
    at: from + 0.12 + (i % 3) * 0.05,
    pan: at[0] / 9,
    note: SCALE[(i * 3) % SCALE.length]! * (radius > 1 ? 0.5 : 1),
    gain: 0.035 + 0.05 * Math.min(1, radius / 1.9),
  }))
  const sides = [channel(chimes, 11, -1), channel(chimes, 29, 1)]
  const highest = Math.max(...sides.map(peakOf))
  return toWav(sides.map(samples => samples.map(value => (value / highest) * PEAK)), RATE)
}

export const CRYSTALLIZATION_SOUNDS = { select: crystallizationClick, intro } satisfies SoundMakers
