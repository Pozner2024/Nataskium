// Касания и трение предметов для интро: шум через фильтры и короткие тоны корпуса. Стерео, чужих записей нет
import { createNoise } from './wav'

export const RATE = 44_100
export const TAU = 2 * Math.PI

export type Stereo = [Float64Array, Float64Array]
type Burst = { hz: number; q: number; decay: number; gain: number }
type Mode = { hz: number; decay: number; gain: number }
type Hit = { at: number; gain: number; pan: number; attack: number; bursts: Burst[]; modes: Mode[] }
type Rub = { from: number; to: number; gain: number; pan: number; hz: number; q: number; speed: (u: number) => number }

export const smooth = (x: number) => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}
export const createStereo = (seconds: number): Stereo => [new Float64Array(Math.round(seconds * RATE)), new Float64Array(Math.round(seconds * RATE))]

export function lowpass(hz: number) {
  const k = 1 - Math.exp((-TAU * hz) / RATE)
  let value = 0
  return (input: number) => (value += (input - value) * k)
}

// Полоса шума постоянной громкости при любой ширине
function bandpass(hz: number, q: number) {
  const w = (TAU * hz) / RATE
  const alpha = Math.sin(w) / (2 * q)
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  const level = Math.sqrt(q / (hz / 1000))
  const turn = 2 * Math.cos(w)
  return (input: number) => {
    const y = (alpha * (input - x2) + turn * y1 - (1 - alpha) * y2) / (1 + alpha);
    [x2, x1, y2, y1] = [x1, input, y1, y]
    return y * level
  }
}

export function createPan(out: Stereo, pan: number) {
  const left = Math.cos(((pan + 1) * Math.PI) / 4)
  const right = Math.sin(((pan + 1) * Math.PI) / 4)
  return (i: number, value: number) => {
    if (i >= out[0].length) return
    out[0][i]! += value * left
    out[1][i]! += value * right
  }
}

// Все касания одной дорожки берут шум из одного источника: порядок вызовов — часть звука
export function createFoley(seed: number) {
  const random = createNoise(seed)

  function addHit(out: Stereo, { at, gain, pan, attack, bursts, modes }: Hit) {
    const first = Math.round(at * RATE)
    const tail = Math.max(...bursts.map(burst => burst.decay), ...modes.map(mode => mode.decay)) * 8
    const filters = bursts.map(({ hz, q }) => bandpass(hz, q))
    const put = createPan(out, pan)
    for (let i = 0; i < tail * RATE; i++) {
      const t = i / RATE
      const white = random()
      let value = 0
      bursts.forEach((burst, k) => { value += burst.gain * filters[k]!(white) * Math.exp(-t / burst.decay) })
      for (const { hz, decay, gain: level } of modes) value += level * Math.sin(TAU * hz * t) * Math.exp(-t / decay)
      put(first + i, value * gain * smooth(t / attack))
    }
  }

  // Трение: громкость и яркость следуют за скоростью движения
  function addRub(out: Stereo, { from, to, gain, pan, hz, q, speed }: Rub) {
    const filter = bandpass(hz, q)
    const grain = lowpass(55)
    const put = createPan(out, pan)
    const first = Math.round(from * RATE)
    const count = Math.round((to - from) * RATE)
    for (let i = 0; i < count; i++) {
      const roughness = 0.75 + 3.2 * Math.abs(grain(random()))
      put(first + i, filter(random()) * roughness * gain * speed(i / count))
    }
  }

  return { random, addHit, addRub }
}

export function finish(sound: Stereo, peak: number, fadeIn: number, fadeOut: number) {
  const length = sound[0].length
  let top = 0
  for (const side of sound) for (const value of side) top = Math.max(top, Math.abs(value))
  for (const side of sound) {
    for (let i = 0; i < length; i++) side[i]! *= (peak / top) * smooth(i / RATE / fadeIn) * smooth((length - 1 - i) / RATE / fadeOut)
  }
}

// Мягкий предел: вершины ударов округляются, а не режутся
export function limit(sound: Stereo, ceiling: number) {
  for (const side of sound) side.forEach((value, i) => { side[i] = ceiling * Math.tanh(value / ceiling) })
}
