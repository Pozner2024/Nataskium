// Звуки выбора ответа для шести тем: синтез без чужих записей
import { createNoise, peakOf, toWav } from './wav'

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
type Noise = { random: () => number; cutoff: (time: number) => number; q: number; gain?: number; envelope: Envelope; at?: number }
type Draw = (out: Float64Array, random: () => number) => void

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

function addNoise(out: Float64Array, { random, cutoff, q, gain = 1, envelope, at = 0 }: Noise): void {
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

function loudness(samples: Float64Array): number {
  const step = Math.floor(LOUDNESS_WINDOW / 4)
  let loudest = 0
  for (let start = 0; start + LOUDNESS_WINDOW / 4 < samples.length; start += step) {
    const energy = samples.subarray(start, start + LOUDNESS_WINDOW).reduce((sum, value) => sum + value * value, 0)
    loudest = Math.max(loudest, Math.sqrt(energy / LOUDNESS_WINDOW))
  }
  return loudest
}

// seed — начальное состояние шума: с ним звуки совпадают с утверждёнными на прослушивании
function click(seconds: number, draw: Draw, seed = 0): ArrayBuffer {
  const samples = new Float64Array(Math.round(seconds * RATE))
  draw(samples, createNoise(seed))
  for (let i = 0; i < FADE_SAMPLES; i++) samples[samples.length - 1 - i]! *= i / FADE_SAMPLES
  const gain = Math.min(TARGET_LOUDNESS / loudness(samples), MAX_PEAK / peakOf(samples))
  return toWav([samples.map(value => value * gain)], RATE)
}

// Двойной отблеск вверх
export const natureOfLightClick = () => click(0.5, (out) => {
  addTone(out, { from: 1568, gain: 0.8, attack: 0.004, decay: 0.07 })
  addTone(out, { from: 2349, gain: 0.8, attack: 0.004, decay: 0.1, at: 0.045 })
  addTone(out, { from: 4699, gain: 0.18, attack: 0.002, decay: 0.06, at: 0.045 })
})

// Глухой щелчок грани
export const cubeClick = () => click(0.2, (out, random) => {
  addNoise(out, { random, cutoff: () => 1500, q: 3, envelope: time => strike(time, 0.0005, 0.009) })
  addTone(out, { from: 300, to: 180, gain: 0.55, attack: 0.001, decay: 0.03 })
}, 3202799972)

// Шорох песка
export const sandsOfTimeClick = () => click(0.35, (out, random) => {
  addNoise(out, { random, cutoff: time => 5200 - 6000 * time, q: 1.1, envelope: time => strike(time, 0.03, 0.07) * (0.75 + 0.25 * Math.abs(random())) })
}, 3282126600)

// Тонкий звон
export const crystallizationClick = () => click(0.9, (out) => {
  addTone(out, { from: 1976, gain: 1, attack: 0.002, decay: 0.16 })
  addTone(out, { from: 1976 * 2.32, gain: 0.4, attack: 0.002, decay: 0.1 })
  addTone(out, { from: 1976 * 4.25, gain: 0.2, attack: 0.002, decay: 0.05 })
})

// Мягкий подъём с одним эхом
export const universeClick = () => click(0.8, (out) => {
  for (const [at, gain] of [[0, 1], [0.17, 0.3]] as const) {
    addTone(out, { from: 262, to: 392, gain, attack: 0.02, decay: 0.1, at })
    addTone(out, { from: 785, gain: gain * 0.15, attack: 0.03, decay: 0.1, at })
  }
})

// Короткий шелест страницы и касание
export const beyondThePageClick = () => click(0.3, (out, random) => {
  addNoise(out, { random, cutoff: time => 3200 - 5000 * time, q: 0.8, envelope: time => bump(time, 0.045, 0.028) })
  addNoise(out, { random, cutoff: () => 900, q: 1.5, gain: 0.8, at: 0.09, envelope: time => strike(time, 0.002, 0.018) })
}, 3058308806)
