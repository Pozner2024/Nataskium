// Звуки «Солнечного стола»: npx tsx scripts/sunny-desk-sounds.ts <папка>
// Синтез без чужих записей: intro.mp3 на всё интро и select.mp3. Нужен Docker с образом hyperframes-lab
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { motion } from '../apps/web/src/entities/intro-theme/sunny-desk/motion'
import { createNoise, toWav } from '../apps/web/src/entities/intro-theme/synthesis/wav'

type Stereo = [Float64Array, Float64Array]
type Burst = { hz: number; q: number; decay: number; gain: number }
type Mode = { hz: number; decay: number; gain: number }
type Hit = { at: number; gain: number; pan: number; attack: number; bursts: Burst[]; modes: Mode[] }
type Rub = { from: number; to: number; gain: number; pan: number; hz: number; q: number; speed: (u: number) => number }

if (!process.argv[2]) throw new Error('Укажите папку для MP3')
const OUTPUT = resolve(process.argv[2])
const { contacts, duration } = motion
const TAU = 2 * Math.PI
const RATE = 44_100
const SEED = 20_261
const SELECT_DURATION = 0.16

// Предмет опускается наклонно: сначала край, затем вся плоскость
const LAPTOP_FLAT = 0.075
const BOOK_FLAT = 0.08

// Общая громкость и мягкий предел: вершины ударов округляются, а не режутся
const INTRO_PEAK = 0.36
const INTRO_LIMIT = 0.212
const SELECT_PEAK = 0.8
const EDGE_FADE = 0.03
const END_FADE = 0.9
// Ранние отражения небольшой комнаты: задержка в секундах, громкость, другой канал
const REFLECTIONS = [[0.011, 0.16, true], [0.019, 0.12, false], [0.031, 0.08, true], [0.047, 0.05, false]] as const
const REFLECTION_HZ = 1900

const random = createNoise(SEED)
const vary = (amount: number) => 1 + random() * amount
const smooth = (x: number) => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}
const createStereo = (seconds: number): Stereo => [new Float64Array(Math.round(seconds * RATE)), new Float64Array(Math.round(seconds * RATE))]

function lowpass(hz: number) {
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
  return (input: number) => {
    const y = (alpha * (input - x2) + 2 * Math.cos(w) * y1 - (1 - alpha) * y2) / (1 + alpha);
    [x2, x1, y2, y1] = [x1, input, y1, y]
    return y * level
  }
}

function put(out: Stereo, i: number, value: number, pan: number) {
  if (i >= out[0].length) return
  out[0][i]! += value * Math.cos(((pan + 1) * Math.PI) / 4)
  out[1][i]! += value * Math.sin(((pan + 1) * Math.PI) / 4)
}

function addHit(out: Stereo, { at, gain, pan, attack, bursts, modes }: Hit) {
  const first = Math.round(at * RATE)
  const tail = Math.max(...bursts.map(burst => burst.decay), ...modes.map(mode => mode.decay)) * 8
  const filters = bursts.map(({ hz, q }) => bandpass(hz, q))
  for (let i = 0; i < tail * RATE; i++) {
    const t = i / RATE
    const white = random()
    let value = 0
    bursts.forEach((burst, k) => { value += burst.gain * filters[k]!(white) * Math.exp(-t / burst.decay) })
    for (const { hz, decay, gain: level } of modes) value += level * Math.sin(TAU * hz * t) * Math.exp(-t / decay)
    put(out, first + i, value * gain * smooth(t / attack), pan)
  }
}

// Трение: громкость и яркость следуют за скоростью движения
function addRub(out: Stereo, { from, to, gain, pan, hz, q, speed }: Rub) {
  const filter = bandpass(hz, q)
  const grain = lowpass(55)
  const first = Math.round(from * RATE)
  const count = Math.round((to - from) * RATE)
  for (let i = 0; i < count; i++) {
    const roughness = 0.75 + 3.2 * Math.abs(grain(random()))
    put(out, first + i, filter(random()) * roughness * gain * speed(i / count), pan)
  }
}

// Алюминий о дерево: плотный низ, короткий сухой отзвук корпуса
function addLaptop(out: Stereo) {
  const touch = (at: number, gain: number) => addHit(out, {
    at, gain, pan: 0, attack: 0.006,
    bursts: [{ hz: 520, q: 0.8, decay: 0.038, gain: 1 }, { hz: 1500, q: 0.8, decay: 0.018, gain: 0.4 }],
    modes: [{ hz: 164, decay: 0.045, gain: 0.28 }, { hz: 517, decay: 0.03, gain: 0.2 }, { hz: 1283, decay: 0.02, gain: 0.09 }, { hz: 2874, decay: 0.014, gain: 0.05 }],
  })
  touch(contacts.laptop, 0.5)
  touch(contacts.laptop + LAPTOP_FLAT, 0.3)
}

function addLid(out: Stereo) {
  const [from, to] = contacts.lid
  addRub(out, { from, to, gain: 0.085, pan: 0, hz: 1150, q: 1.1, speed: u => 4 * u * (1 - u) })
  addHit(out, { at: to, gain: 0.16, pan: 0, attack: 0.004, bursts: [{ hz: 800, q: 1, decay: 0.012, gain: 1 }], modes: [{ hz: 390, decay: 0.02, gain: 0.3 }] })
}

// Пластик: выше и суше ноутбука, затем короткое скольжение
function addMouse(out: Stereo) {
  addHit(out, {
    at: contacts.mouse, gain: 0.5, pan: -0.25, attack: 0.005,
    bursts: [{ hz: 950, q: 1, decay: 0.028, gain: 1 }, { hz: 2500, q: 1, decay: 0.01, gain: 0.2 }],
    modes: [{ hz: 318, decay: 0.022, gain: 0.35 }, { hz: 871, decay: 0.013, gain: 0.16 }],
  })
  addRub(out, { from: contacts.mouse + 0.012, to: contacts.mouseRest, gain: 0.12, pan: -0.23, hz: 1900, q: 0.8, speed: u => smooth(u / 0.08) * (1 - u) ** 1.3 })
}

// Ткань и бумага: глухой мягкий хлопок, край раньше плоскости, следом выдох воздуха между страницами
function addBook(out: Stereo, at: number, index: number) {
  const size = [1, 1.13, 1.07][index]! * vary(0.03)
  const pan = -0.1 + 0.03 * random()
  const gain = [0.68, 0.58, 0.61][index]! * vary(0.06)
  addHit(out, {
    at, gain: gain * 0.5, pan, attack: 0.007,
    bursts: [{ hz: 680 * size, q: 0.7, decay: 0.02 * vary(0.15), gain: 1 }],
    modes: [{ hz: 196 * size, decay: 0.022, gain: 0.25 }],
  })
  addHit(out, {
    at: at + BOOK_FLAT * vary(0.06), gain, pan, attack: 0.009,
    bursts: [{ hz: 480 * size, q: 0.6, decay: 0.052 * vary(0.12), gain: 1 }, { hz: 1100 * size, q: 0.6, decay: 0.03 * vary(0.15), gain: 0.35 }],
    modes: [{ hz: 138 * size, decay: 0.04, gain: 0.25 }],
  })
  addRub(out, { from: at + BOOK_FLAT + 0.01, to: at + BOOK_FLAT + 0.17, gain: 0.09 * vary(0.2), pan, hz: 2600 * size, q: 0.6, speed: u => smooth(u / 0.15) * (1 - u) ** 2 })
}

// Пробка: почти без отзвука
const addCoaster = (out: Stereo) => addHit(out, {
  at: contacts.coaster, gain: 0.48, pan: 0.28, attack: 0.007,
  bursts: [{ hz: 600, q: 0.7, decay: 0.032, gain: 1 }, { hz: 1700, q: 0.7, decay: 0.012, gain: 0.35 }],
  modes: [{ hz: 232, decay: 0.018, gain: 0.25 }],
})

// Керамика на пробке: глухое касание и крошечный негармоничный звон
const addMug = (out: Stereo) => addHit(out, {
  at: contacts.mug, gain: 0.4, pan: 0.28, attack: 0.006,
  bursts: [{ hz: 560, q: 0.8, decay: 0.035, gain: 1 }, { hz: 1700, q: 0.8, decay: 0.009, gain: 0.15 }],
  modes: [{ hz: 268, decay: 0.03, gain: 0.35 }, { hz: 1874, decay: 0.06, gain: 0.035 }, { hz: 2963, decay: 0.04, gain: 0.015 }],
})

// Экран загорается: один тёплый тон без мелодии, гаснет до появления вопроса
function addScreen(out: Stereo) {
  const [from, to] = contacts.screen
  const length = 2.6
  for (let i = 0; i < length * RATE; i++) {
    const t = i / RATE
    const level = smooth(t / (to - from)) * Math.exp(-Math.max(0, t - (to - from)) / 0.55) * (1 - smooth((t - 1.9) / 0.7))
    const tone = Math.sin(TAU * 392 * t) + 0.35 * Math.sin(TAU * 588.4 * t) + 0.12 * Math.sin(TAU * 784.9 * t)
    put(out, Math.round(from * RATE) + i, 0.034 * level * tone, 0)
  }
}

// Едва слышный воздух комнаты, чтобы между касаниями не было цифровой пустоты
function addAir(out: Stereo) {
  for (const side of out) {
    const [soft, softer, floor] = [lowpass(900), lowpass(1400), lowpass(140)]
    for (let i = 0; i < side.length; i++) {
      const value = softer(soft(random()))
      side[i]! += (value - floor(value)) * 0.012
    }
  }
}

function addRoom([left, right]: Stereo) {
  const dry = [left.slice(), right.slice()] as const
  for (const [delay, gain, isSwapped] of REFLECTIONS) {
    const shift = Math.round(delay * RATE);
    [left, right].forEach((side, channel) => {
      const source = dry[isSwapped ? 1 - channel : channel]!
      const soft = lowpass(REFLECTION_HZ)
      for (let i = shift; i < side.length; i++) side[i]! += soft(source[i - shift]!) * gain
    })
  }
}

function finish(sound: Stereo, peak: number, fadeIn: number, fadeOut: number) {
  const length = sound[0].length
  let top = 0
  for (const side of sound) for (const value of side) top = Math.max(top, Math.abs(value))
  for (const side of sound) {
    for (let i = 0; i < length; i++) side[i]! *= (peak / top) * smooth(i / RATE / fadeIn) * smooth((length - 1 - i) / RATE / fadeOut)
  }
}

function save(name: string, channels: Float64Array[], bitrate: string) {
  const user = `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`
  execFileSync('docker', [
    'run', '--rm', '-i', '--network', 'none', '--user', user, '-v', `${OUTPUT}:/out`,
    '--entrypoint', 'ffmpeg', 'hyperframes-lab:latest', '-v', 'error', '-y', '-f', 'wav', '-i', '-',
    '-c:a', 'libmp3lame', '-b:a', bitrate, `/out/${name}.mp3`,
  ], { input: Buffer.from(toWav(channels, RATE)) })
}

function makeIntro(): Stereo {
  const out = createStereo(duration)
  addLaptop(out)
  addLid(out)
  addMouse(out)
  contacts.books.forEach((at, index) => addBook(out, at, index))
  addCoaster(out)
  addMug(out)
  addRoom(out)
  addScreen(out)
  addAir(out)
  finish(out, INTRO_PEAK, EDGE_FADE, END_FADE)
  for (const side of out) side.forEach((value, i) => { side[i] = INTRO_LIMIT * Math.tanh(value / INTRO_LIMIT) })
  return out
}

// Подушечка пальца о тёплое дерево
function makeSelect(): Stereo {
  const out = createStereo(SELECT_DURATION)
  addHit(out, {
    at: 0.004, gain: 1, pan: 0, attack: 0.002,
    bursts: [{ hz: 700, q: 0.9, decay: 0.024, gain: 1 }, { hz: 1900, q: 0.9, decay: 0.008, gain: 0.25 }],
    modes: [{ hz: 294, decay: 0.03, gain: 0.55 }, { hz: 741, decay: 0.018, gain: 0.15 }],
  })
  finish(out, SELECT_PEAK, 0.001, EDGE_FADE)
  return out
}

mkdirSync(OUTPUT, { recursive: true })
save('intro', makeIntro(), '96k')
save('select', [makeSelect()[0]], '64k')
