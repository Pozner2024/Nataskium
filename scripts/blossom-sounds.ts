// Звуки «Цветения»: npx tsx scripts/blossom-sounds.ts <папка>
// Синтез без чужих записей: intro.mp3 на всё интро и select.mp3. Нужен Docker с образом hyperframes-lab
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { motion } from '../apps/web/src/entities/intro-theme/blossom/motion'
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
const SEED = 20_270
const SELECT_DURATION = 0.26
// Звук нарастает не сразу: начинается чуть раньше касания
const TOUCH_LEAD = 0.012

const INTRO_PEAK = 0.2
const INTRO_LIMIT = 0.18
const SELECT_PEAK = 0.24
const EDGE_FADE = 0.03
const START_FADE = 0.8
const END_FADE = 0.9

// Каждая дорожка начинает шум заново: правки одной не меняют другую
let random = createNoise(SEED)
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

// Скорость скольжения: разгон, затем плавная остановка
const slide = (u: number) => 4 * u * (1 - u)

// Лепесток почти невесом: еле слышное касание
const addPetal = (out: Stereo) => addHit(out, {
  at: contacts.petal, gain: 0.05, pan: -0.35, attack: 0.012,
  bursts: [{ hz: 1500, q: 0.7, decay: 0.022, gain: 1 }],
  modes: [],
})

// Ноутбук мягко опускается на мрамор
function addLaptop(out: Stereo) {
  addHit(out, {
    at: contacts.laptop[1] - TOUCH_LEAD, gain: 0.2, pan: 0, attack: 0.014,
    bursts: [{ hz: 480, q: 0.7, decay: 0.04, gain: 1 }, { hz: 1300, q: 0.7, decay: 0.016, gain: 0.25 }],
    modes: [{ hz: 172, decay: 0.045, gain: 0.25 }, { hz: 521, decay: 0.028, gain: 0.12 }],
  })
}

function addLid(out: Stereo) {
  const [from, to] = contacts.lid
  addRub(out, { from: from + 0.05, to, gain: 0.05, pan: 0, hz: 1150, q: 1.1, speed: slide })
}

// Книга: одно мягкое касание, слышен в основном шелест страниц
function addBook(out: Stereo) {
  const at = contacts.book[1] - TOUCH_LEAD
  addHit(out, {
    at, gain: 0.14, pan: 0.3, attack: 0.026,
    bursts: [{ hz: 700, q: 0.6, decay: 0.045, gain: 1 }, { hz: 1300, q: 0.6, decay: 0.03, gain: 0.4 }],
    modes: [],
  })
  addRub(out, { from: at - 0.02, to: at + 0.28, gain: 0.1, pan: 0.3, hz: 2300, q: 0.6, speed: u => smooth(u / 0.3) * (1 - u) ** 2 })
}

// Керамика на тканевой обложке: глухо, с крошечным звоном
const addMug = (out: Stereo) => addHit(out, {
  at: contacts.mug[1] - TOUCH_LEAD, gain: 0.2, pan: 0.3, attack: 0.01,
  bursts: [{ hz: 520, q: 0.8, decay: 0.036, gain: 1 }, { hz: 1500, q: 0.8, decay: 0.01, gain: 0.12 }],
  modes: [{ hz: 262, decay: 0.032, gain: 0.32 }, { hz: 1862, decay: 0.07, gain: 0.03 }, { hz: 2941, decay: 0.045, gain: 0.012 }],
})

// Блокнот ложится с шелестом, ручка — на мягкую обложку
function addJournal(out: Stereo) {
  const at = contacts.journal[1] - TOUCH_LEAD
  addHit(out, {
    at, gain: 0.12, pan: -0.2, attack: 0.022,
    bursts: [{ hz: 780, q: 0.6, decay: 0.04, gain: 1 }, { hz: 1500, q: 0.6, decay: 0.024, gain: 0.3 }],
    modes: [],
  })
  addRub(out, { from: at - 0.02, to: at + 0.2, gain: 0.05, pan: -0.2, hz: 2100, q: 0.6, speed: u => smooth(u / 0.3) * (1 - u) ** 2 })
  addHit(out, {
    at: contacts.pen[1] - TOUCH_LEAD, gain: 0.07, pan: -0.15, attack: 0.008,
    bursts: [{ hz: 1100, q: 0.8, decay: 0.02, gain: 1 }],
    modes: [{ hz: 640, decay: 0.018, gain: 0.2 }],
  })
}

// Тонкая оправа о мрамор
const addGlasses = (out: Stereo) => addHit(out, {
  at: contacts.glasses[1] - TOUCH_LEAD, gain: 0.1, pan: 0.1, attack: 0.006,
  bursts: [{ hz: 1500, q: 0.9, decay: 0.018, gain: 1 }],
  modes: [{ hz: 903, decay: 0.022, gain: 0.3 }, { hz: 2417, decay: 0.03, gain: 0.08 }],
})

// Экран: тон начинается с подсветкой, раскрывается вместе с картинкой и гаснет до появления вопроса
function addScreen(out: Stereo) {
  const from = contacts.screenGlow[0]
  const full = contacts.picture[1] - from
  const length = 2.7
  for (let i = 0; i < length * RATE; i++) {
    const t = i / RATE
    const level = smooth(t / full) * Math.exp(-Math.max(0, t - full) / 0.55) * (1 - smooth((t - 1.9) / 0.8))
    const tone = Math.sin(TAU * 349.2 * t) + 0.35 * Math.sin(TAU * 523.9 * t) + 0.1 * Math.sin(TAU * 698.9 * t)
    put(out, Math.round(from * RATE) + i, 0.018 * level * tone, 0)
  }
}

// Открытая терраса: далёкое дыхание моря и лёгкий ветер
function addSea(out: Stereo) {
  out.forEach((side, channel) => {
    const [soft, softer, floor] = [lowpass(700), lowpass(1200), lowpass(130)]
    for (let i = 0; i < side.length; i++) {
      const t = i / RATE
      const wave = 0.6 + 0.4 * Math.sin(TAU * 0.16 * t - 1 + 0.5 * channel)
      const value = softer(soft(random()))
      side[i]! += (value - floor(value)) * 0.018 * wave
    }
  })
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
  for (const add of [addPetal, addLaptop, addLid, addBook, addMug, addJournal, addGlasses, addScreen, addSea]) add(out)
  finish(out, INTRO_PEAK, START_FADE, END_FADE)
  for (const side of out) side.forEach((value, i) => { side[i] = INTRO_LIMIT * Math.tanh(value / INTRO_LIMIT) })
  return out
}

// Лепесток под пальцем: мягкое касание без щелчка
function makeSelect(): Stereo {
  const out = createStereo(SELECT_DURATION)
  addHit(out, {
    at: 0.004, gain: 1, pan: 0, attack: 0.016,
    bursts: [{ hz: 480, q: 0.7, decay: 0.03, gain: 1 }],
    modes: [{ hz: 349, decay: 0.045, gain: 0.4 }, { hz: 523, decay: 0.03, gain: 0.12 }],
  })
  finish(out, SELECT_PEAK, 0.004, EDGE_FADE * 2)
  return out
}

mkdirSync(OUTPUT, { recursive: true })
save('intro', makeIntro(), '96k')
random = createNoise(SEED)
save('select', [makeSelect()[0]], '64k')
