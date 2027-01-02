// Тихие звуки выбора ответа в тон мелодии темы: синтез без чужих записей.
// Громкость заложена в peak: нажатие не громче мелодии
import { createNoise, peakOf, toWav } from './wav'

const TAU = 2 * Math.PI
const RATE = 44_100
const FADE_SAMPLES = 0.02 * RATE
const NOISE_SEED = 2027
const NOISE_GAIN = 6

type Tone = { hz: number; gain: number; attack: number; decay: number; at?: number }
type Noise = { from: number; to: number; q: number; gain: number; attack: number; decay: number; at?: number }
type Click = { seconds: number; peak: number; tones: readonly Tone[]; noises: readonly Noise[] }

const envelope = (time: number, attack: number, decay: number) =>
  time < attack ? Math.sin((Math.PI / 2) * (time / attack)) ** 2 : Math.exp(-(time - attack) / decay)

function addTone(out: Float64Array, { hz, gain, attack, decay, at = 0 }: Tone): void {
  for (let i = Math.round(at * RATE); i < out.length; i++) {
    const time = i / RATE - at
    out[i]! += gain * Math.sin(TAU * hz * time) * envelope(time, attack, decay)
  }
}

function addNoise(out: Float64Array, { from, to, q, gain, attack, decay, at = 0 }: Noise, seed: number): void {
  const random = createNoise(seed)
  let low = 0
  let band = 0
  // Три сглаживания подряд убирают шипение выше полосы
  const smooth = [0, 0, 0]
  for (let i = Math.round(at * RATE); i < out.length; i++) {
    const time = i / RATE - at
    const cutoff = from + (to - from) * Math.min(1, time / (attack + 2 * decay))
    const step = 2 * Math.sin((Math.PI * cutoff) / RATE)
    low += step * band
    band += step * (random() - low - band / q)
    let value = band
    smooth.forEach((last, k) => {
      value = last + (value - last) * Math.min(1, step)
      smooth[k] = value
    })
    out[i]! += NOISE_GAIN * gain * value * envelope(time, attack, decay)
  }
}

function softClick({ seconds, peak, tones, noises }: Click): ArrayBuffer {
  const samples = new Float64Array(Math.round(seconds * RATE))
  tones.forEach(tone => addTone(samples, tone))
  noises.forEach((noise, index) => addNoise(samples, noise, NOISE_SEED + index))
  const highest = peakOf(samples)
  return toWav([samples.map((value, i) => (value * peak * Math.min(1, (samples.length - 1 - i) / FADE_SAMPLES)) / highest)], RATE)
}

// Приглушённый щипок на нотах мелодии: ре-диез и ля-диез
export const cubeClick = () => softClick({
  seconds: 0.3,
  peak: 0.07,
  tones: [
    { hz: 311.1, gain: 1, attack: 0.005, decay: 0.05 },
    { hz: 466.2, gain: 0.5, attack: 0.005, decay: 0.035 },
  ],
  noises: [{ from: 900, to: 700, q: 0.8, gain: 0.35, attack: 0.002, decay: 0.01 }],
})

// Страница ложится: низкий шелест и мягкое касание
export const beyondThePageClick = () => softClick({
  seconds: 0.32,
  peak: 0.12,
  tones: [{ hz: 293.7, gain: 0.35, attack: 0.008, decay: 0.035, at: 0.06 }],
  noises: [
    { from: 2000, to: 1100, q: 0.6, gain: 1, attack: 0.045, decay: 0.045 },
    { from: 620, to: 520, q: 0.8, gain: 0.7, attack: 0.008, decay: 0.03, at: 0.06 },
  ],
})

// Тихий щипок струны на ноте мелодии: до
export const butterflyClick = () => softClick({
  seconds: 0.4,
  peak: 0.09,
  tones: [
    { hz: 523.3, gain: 1, attack: 0.004, decay: 0.08 },
    { hz: 1046.5, gain: 0.3, attack: 0.003, decay: 0.045 },
    { hz: 1570, gain: 0.1, attack: 0.002, decay: 0.025 },
  ],
  noises: [{ from: 1200, to: 900, q: 0.8, gain: 0.18, attack: 0.002, decay: 0.008 }],
})
