// Звуки темы интро «Природа света»: синтез без чужих записей
import { natureOfLightClick } from '../../synthesis/clicks'
import type { SoundMakers } from '../../synthesis/serveSounds'
import { createNoise, peakOf, toWav } from '../../synthesis/wav'
import { EVENTS } from '../motion'
import { smooth } from '../timing'

const TAU = 2 * Math.PI
const RATE = 32_000
const FADE_SECONDS = 0.08
// Ре мажор с большой септимой и ноной: по голосу на каждый цвет спектра
const CHORD = [146.83, 220, 293.66, 369.99, 440, 554.37, 659.26]
const WHITE = 293.66

type Draw = (time: number) => number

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

function render(seconds: number, peak: number, draw: Draw, wet = 0.2): ArrayBuffer {
  const dry = new Float64Array(Math.round(seconds * RATE))
  for (let i = 0; i < dry.length; i++) dry[i] = draw(i / RATE)
  const samples = room(dry, wet)
  const highest = peakOf(samples)
  return toWav([samples.map((v, i) => (v / highest) * peak * Math.min(1, (samples.length - 1 - i) / (FADE_SECONDS * RATE)))], RATE)
}

// Стекло: негармоничные обертоны, верхние тихие и короткие, атака мягкая
const glass = (time: number, frequency: number, attack = 0.014) => (time < 0 ? 0 : smooth(0, attack, time) * (
  Math.sin(TAU * frequency * time) * Math.exp(-time / 0.5)
  + 0.28 * Math.sin(TAU * frequency * 2.32 * time) * Math.exp(-time / 0.2)
  + 0.06 * Math.sin(TAU * frequency * 4.25 * time) * Math.exp(-time / 0.07)))

// Голос аккорда: два чуть расстроенных тона дышат сами
const voice = (phase: number, time: number, i: number) => Math.sin(phase) + 0.5 * Math.sin(phase * 1.0025 + i) + 0.12 * Math.sin(2 * phase + time)

function beam(): ArrayBuffer {
  const air = createAir(11)
  return render(2, 0.16, t => smooth(0, 0.8, t) * (1 - smooth(0.9, 2, t)) * (air(700) * 2.4 + 0.22 * Math.sin(TAU * 293.66 * t) + 0.1 * Math.sin(TAU * 440 * t)))
}

// Веер раскрывается — голоса вступают снизу вверх, от красного к фиолетовому
function spectrum(): ArrayBuffer {
  const open = EVENTS.lensIn - EVENTS.prismOut
  return render(open + 1, 0.34, t => CHORD.reduce((sum, f, i) => {
    const from = i * (open * 0.11)
    return sum + voice(TAU * f * t, t, i) * smooth(from, from + 0.9, t) / (1 + i * 0.22)
  }, 0) * (1 - smooth(open, open + 0.95, t)))
}

// Линза сводит цвета — голоса съезжаются в один тон
function merge(): ArrayBuffer {
  const seconds = EVENTS.secondOut - EVENTS.lensIn
  const phases = CHORD.map(() => 0)
  return render(seconds + 2.1, 0.34, (t) => {
    const s = smooth(0.2, seconds, t)
    const sum = CHORD.reduce((total, f, i) => {
      phases[i]! += (TAU * f * (WHITE / f) ** s) / RATE
      return total + voice(phases[i]!, t, i) * (i === 2 ? 1 + 1.6 * s : 1 - s) / (1 + i * 0.22)
    }, 0)
    return sum * smooth(0, 0.95, t) * (1 - smooth(seconds + 0.3, seconds + 2.05, t))
  })
}

function bloom(): ArrayBuffer {
  const breath = createAir(23)
  const swell = EVENTS.white - EVENTS.glow
  return render(swell + 1.7, 0.26, t => smooth(0, swell * 0.8, t) * (1 - smooth(swell * 0.8, swell + 1.65, t))
    * (breath(420 + 500 * smooth(0, swell, t)) * 2.6 + 0.16 * Math.sin(TAU * 146.83 * t) + 0.16 * Math.sin(TAU * 293.66 * t) + 0.08 * Math.sin(TAU * 440 * t)))
}

// Смена вопроса: почти неслышный перелив, чтобы не отвлекать от задания. Чистые низкие тоны без звона, вступают мягко
const RUN = [220, 293.66, 329.63, 369.99, 440]
const hum = (time: number, frequency: number) => (time < 0 ? 0 : smooth(0, 0.16, time) * Math.exp(-time / 0.4) * Math.sin(TAU * frequency * time))
const ripple = (notes: number[]): Draw => (t) => notes.reduce((sum, f, i) => sum + hum(t - i * 0.15, f), 0)

export const NATURE_OF_LIGHT_SOUNDS = {
  beam,
  mirror: () => render(2, 0.2, t => glass(t, 880)),
  prism: () => render(2, 0.2, t => glass(t, 739.99) + 0.5 * glass(t - 0.07, 1108.73)),
  spectrum,
  merge,
  bloom,
  select: natureOfLightClick,
  'swap-forward': () => render(1.9, 0.03, ripple(RUN)),
  'swap-back': () => render(1.9, 0.03, ripple([...RUN].reverse())),
} satisfies SoundMakers
