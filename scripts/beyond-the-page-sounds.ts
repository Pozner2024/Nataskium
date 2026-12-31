// Звук «За пределами страницы»: npx tsx scripts/beyond-the-page-sounds.ts <папка>
// Синтез без чужих записей, моменты — из motion.ts. Нужен Docker с образом hyperframes-lab. Выбор ответа (select.mp3) делает theme-click-sounds.ts
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import layout from '../apps/web/src/entities/intro-theme/beyond-the-page/layout.json'
import { motion } from '../apps/web/src/entities/intro-theme/beyond-the-page/motion'
import { createNoise, toWav } from '../apps/web/src/entities/intro-theme/synthesis/wav'

type Mode = { hz: number; decay: number; gain: number }
type Touch = { at: number; gain: number; pan: number; hz: number; decay: number; modes?: Mode[]; attack?: number }
type Voice = { from: number; seconds: number; pan: (u: number) => number; draw: (t: number, u: number) => number }

if (!process.argv[2]) throw new Error('Укажите папку для MP3')
const OUTPUT = resolve(process.argv[2])
const { duration, book, lines, tunnel, scatter } = motion
const RATE = 44_100
const TAU = 2 * Math.PI
const SEED = 20_311
const TAIL = 0.2
const PEAK = 0.36
const LIMIT = 0.26
const START_FADE = 0.12
const END_FADE = 0.8
const LEAVES = 7
// Ре мажор без резких ступеней: любые соседние ноты звучат мягко
const SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99]
const LETTER_STEPS = [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 7]
const LINE_STEPS = [0, 1, 3, 2, 3]
const REFLECTIONS = [
  { delay: 0.013, gain: 0.16 }, { delay: 0.023, gain: 0.13 }, { delay: 0.037, gain: 0.1 }, { delay: 0.059, gain: 0.08 },
  { delay: 0.083, gain: 0.06 }, { delay: 0.127, gain: 0.045 }, { delay: 0.181, gain: 0.03 }, { delay: 0.24, gain: 0.02 },
]

const random = createNoise(SEED)
const length = Math.floor((duration + TAIL) * RATE)
const out = [new Float64Array(length), new Float64Array(length)] as const
const sine = (hz: number, t: number) => Math.sin(TAU * hz * t)
const swell = (u: number, power = 1) => Math.sin(Math.PI * u) ** power
const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}

function lowpass(hz: number) {
  const k = 1 - Math.exp((-TAU * hz) / RATE)
  let value = 0
  return (input: number) => (value += (input - value) * k)
}

// Полоса шума с плавно меняющейся частотой
function sweep(q: number) {
  let [low, band] = [0, 0]
  return (input: number, hz: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, 9000)) / RATE)
    low += f * band
    band += f * (input - low - band / q)
    return band * Math.sqrt(1000 / hz)
  }
}

function add({ from, seconds, pan, draw }: Voice) {
  const count = Math.round(seconds * RATE)
  const first = Math.round(from * RATE)
  for (let i = 0; i < count; i++) {
    const value = draw(i / RATE, i / count)
    const at = first + i
    if (at < 0 || at >= length) continue
    const angle = ((pan(i / count) + 1) * Math.PI) / 4
    out[0][at]! += value * Math.cos(angle)
    out[1][at]! += value * Math.sin(angle)
  }
}

function addTouch({ at, gain, pan, hz, decay, modes = [], attack = 0.012 }: Touch) {
  const filter = sweep(0.7)
  add({
    from: at, seconds: decay * 9 + 0.12, pan: () => pan,
    draw: (t) => {
      const ring = modes.reduce((sum, mode) => sum + mode.gain * sine(mode.hz, t) * Math.exp(-t / mode.decay), 0)
      return gain * smooth(t / attack) * (filter(random(), hz) * Math.exp(-t / decay) + ring)
    },
  })
}

// Воздух комнаты: ровный, без гула
function addRoom() {
  for (const side of out) {
    const [soft, softer, floor] = [lowpass(1100), lowpass(1500), lowpass(180)]
    for (let i = 0; i < length; i++) {
      const value = softer(soft(random()))
      side[i]! += (value - floor(value)) * 0.011
    }
  }
}

// Проход мимо шкафа: тихое движение воздуха слева
function addWalk() {
  const filter = sweep(0.55)
  add({ from: 0.02, seconds: 1.2, pan: (u) => -0.7 + 0.7 * u, draw: (_, u) => filter(random(), 420 + 380 * swell(u)) * 0.03 * swell(u, 1.4) })
}

// Переплёт: ткань трётся о стол, корешок чуть поскрипывает, крышка мягко ложится
function addCover() {
  const filter = sweep(0.8)
  const grain = lowpass(40)
  add({
    from: book.from - 0.04, seconds: 0.8, pan: (u) => 0.25 - 0.4 * u,
    draw: (_, u) => filter(random(), 620 + 500 * u) * (0.6 + 3 * Math.abs(grain(random()))) * 0.055 * swell(u, 1.5),
  })
  for (let k = 0; k < 9; k++) {
    addTouch({
      at: book.from + 0.12 + 0.052 * k + 0.012 * random(), gain: 0.018 + 0.012 * Math.abs(random()), pan: 0.05, hz: 900 + 130 * k,
      decay: 0.006, modes: [{ hz: 410 + 22 * k, decay: 0.012, gain: 0.5 }], attack: 0.002,
    })
  }
  addTouch({
    at: book.from + 0.83, gain: 0.27, pan: -0.35, hz: 420, decay: 0.045, attack: 0.016,
    modes: [{ hz: 112, decay: 0.07, gain: 0.34 }, { hz: 187, decay: 0.05, gain: 0.24 }, { hz: 334, decay: 0.03, gain: 0.1 }],
  })
}

// У каждого листа свой взмах, тихий хруст бумаги и касание
function addLeaves() {
  for (let k = 0; k < LEAVES; k++) {
    const from = book.from + book.leafLag + book.leafStep * k + 0.17
    const seconds = book.leaf * (0.92 + 0.1 * random())
    const [air, crisp, grain] = [sweep(0.75), sweep(1.1), lowpass(70)]
    const tone = 1 + 0.16 * random()
    const level = 0.055 + 0.02 * (k / (LEAVES - 1))
    add({
      from, seconds, pan: (u) => 0.45 - 0.9 * u,
      draw: (_, u) => {
        const speed = swell(u, 1.8)
        const noise = random()
        const crackle = Math.abs(grain(random())) ** 1.5 * 9
        return level * speed * (air(noise, (1300 + 1900 * speed) * tone) + 0.35 * crackle * crisp(noise, 4200 * tone))
      },
    })
    addTouch({ at: from + seconds * 0.86, gain: k === LEAVES - 1 ? 0.07 : 0.035, pan: -0.4, hz: 1100 * tone, decay: 0.022 })
  }
}

// Буквы отрываются от бумаги: крошечные мягкие тоны, каждый в своём месте. Под строкой раскрывается тёплый вздох
function addFirstLine() {
  const line = layout.lines[0]!.text
  let note = 0
  ;[...line].forEach((char, i) => {
    if (char === ' ') return
    const at = lines.from[0] + i * lines.hoverStep + 0.16
    const pan = () => -0.6 + (1.2 * i) / line.length
    const hz = SCALE[LETTER_STEPS[note++ % LETTER_STEPS.length]!]!
    const filter = sweep(1)
    add({ from: at, seconds: 1.3, pan, draw: (t) => smooth(t / 0.03) * Math.exp(-t / 0.26) * 0.0085 * (sine(hz, t) + 0.3 * sine(hz * 2.003, t) * Math.exp(-t / 0.1)) })
    add({ from: at - 0.05, seconds: 0.2, pan, draw: (_, u) => filter(random(), 2600) * 0.012 * swell(u, 2) })
  })
  const breath = sweep(0.6)
  add({
    from: lines.from[0] + 0.1, seconds: 3.1, pan: () => 0,
    draw: (t, u) => {
      const level = smooth(t / 1.3) * (1 - smooth((u - 0.5) / 0.5))
      const chord = sine(146.83, t) + 0.8 * sine(220.2, t) + 0.5 * sine(369.6, t) * (0.8 + 0.2 * sine(0.7, t))
      return level * (0.02 * chord + 0.014 * breath(random(), 700 + 900 * level))
    },
  })
}

// У каждой следующей строки свой тихий аккорд: верхние справа, нижние слева
function addNextLines() {
  const starts = lines.from.slice(1)
  starts.forEach((from, k) => [0, 2, 4].forEach((step, n) => {
    const hz = SCALE[(step + LINE_STEPS[k]!) % SCALE.length]!
    add({
      from: from + 0.2 + 0.07 * n, seconds: 1.8, pan: () => (k % 2 ? 0.35 : -0.35) + 0.2 * (n - 1),
      draw: (t) => smooth(t / 0.06) * Math.exp(-t / 0.42) * 0.011 * (sine(hz, t) + 0.25 * sine(hz * 2.003, t) * Math.exp(-t / 0.12)),
    })
  }))
  starts.forEach((from, k) => {
    const filter = sweep(0.8)
    add({ from, seconds: 0.8, pan: (u) => (k % 2 ? 0.5 : -0.5) * (1 - u), draw: (_, u) => filter(random(), 1500 + 1300 * u) * 0.02 * swell(u, 2) })
  })
}

// Полёт через кольца: мягкий поток, который раскрывается и стихает к разлёту
function addTunnel() {
  for (const side of [-1, 1]) {
    const filter = sweep(0.55)
    add({
      from: tunnel.from, seconds: 4.3, pan: (u) => side * (0.3 + 0.6 * u),
      draw: (_, u) => filter(random(), 380 + 900 * swell(Math.min(1, u * 1.15), 2)) * 0.034 * swell(u, 1.3),
    })
  }
  add({
    from: tunnel.from + 0.15, seconds: 4.6, pan: () => 0,
    draw: (t, u) => {
      const level = smooth(t / 1.6) * (1 - smooth((u - 0.6) / 0.4))
      return level * 0.016 * (sine(146.83, t) + 0.8 * sine(220.2, t) + 0.45 * sine(293.9, t) + 0.3 * sine(440.5, t) * (0.7 + 0.3 * sine(0.6, t)))
    },
  })
}

// Разлёт: россыпь крошечных искр и спокойная последняя нота
function addScatter() {
  const sparks = 34
  for (let k = 0; k < sparks; k++) {
    const u = k / sparks
    const hz = 2 * SCALE[Math.floor(SCALE.length * Math.abs(random())) % SCALE.length]!
    const pan = 0.85 * random()
    add({ from: scatter.from + 0.05 + 1.5 * u ** 0.8, seconds: 0.7, pan: () => pan, draw: (t) => smooth(t / 0.012) * Math.exp(-t / 0.13) * 0.0045 * (1 - 0.5 * u) * sine(hz, t) })
  }
  const filter = sweep(0.7)
  add({ from: scatter.from, seconds: 1.5, pan: (u) => 0.4 - 0.8 * u, draw: (_, u) => filter(random(), 2200 - 1200 * u) * 0.028 * swell(u ** 0.7, 2) })
  for (const [hz, gain] of [[293.66, 0.016], [440, 0.011], [587.33, 0.007]] as const) {
    add({ from: scatter.from + 1.05, seconds: 1.9, pan: () => 0, draw: (t) => smooth(t / 0.25) * Math.exp(-t / 0.8) * gain * sine(hz, t) })
  }
}

// Небольшая комната: ранние отражения и короткий мягкий хвост
function addReflections() {
  const dry = [out[0].slice(), out[1].slice()] as const
  REFLECTIONS.forEach(({ delay, gain }, k) => out.forEach((side, channel) => {
    const source = dry[k % 2 ? channel : 1 - channel]!
    const soft = lowpass(2400)
    const shift = Math.round(delay * RATE)
    for (let i = shift; i < length; i++) side[i]! += soft(source[i - shift]!) * gain
  }))
}

function finish() {
  let top = 0
  for (const side of out) {
    const floor = lowpass(45)
    for (let i = 0; i < length; i++) {
      side[i]! -= floor(side[i]!)
      top = Math.max(top, Math.abs(side[i]!))
    }
  }
  for (const side of out) {
    for (let i = 0; i < length; i++) {
      side[i] = LIMIT * Math.tanh((side[i]! * PEAK) / top / LIMIT) * smooth(i / RATE / START_FADE) * smooth((length - 1 - i) / RATE / END_FADE)
    }
  }
}

for (const part of [addRoom, addWalk, addCover, addLeaves, addFirstLine, addNextLines, addTunnel, addScatter, addReflections, finish]) part()
mkdirSync(OUTPUT, { recursive: true })
const user = `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`
execFileSync('docker', [
  'run', '--rm', '-i', '--network', 'none', '--user', user, '-v', `${OUTPUT}:/out`,
  '--entrypoint', 'ffmpeg', 'hyperframes-lab:latest', '-v', 'error', '-y', '-f', 'wav', '-i', '-',
  '-c:a', 'libmp3lame', '-b:a', '96k', '/out/intro.mp3',
], { input: Buffer.from(toWav([...out], RATE)) })
