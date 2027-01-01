// Звуки «Цветения»: синтез без чужих записей. Моменты берутся из motion.ts
import { createFoley, createPan, createStereo, finish, limit, lowpass, RATE, smooth, TAU, type Stereo } from '../synthesis/foley'
import type { SoundMakers } from '../synthesis/serveSounds'
import { toWav } from '../synthesis/wav'
import { motion } from './motion'

const { contacts, duration } = motion
const SEED = 20_270
const SELECT_DURATION = 0.26
// Звук нарастает не сразу: начинается чуть раньше касания
const TOUCH_LEAD = 0.012

const INTRO_PEAK = 0.2
const INTRO_LIMIT = 0.18
const SELECT_PEAK = 0.24
const SELECT_FADE = 0.06
const START_FADE = 0.8
const END_FADE = 0.9

function intro(): ArrayBuffer {
  const { random, addHit, addRub } = createFoley(SEED)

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
    const put = createPan(out, 0)
    const from = contacts.screenGlow[0]
    const full = contacts.picture[1] - from
    const length = 2.7
    for (let i = 0; i < length * RATE; i++) {
      const t = i / RATE
      const level = smooth(t / full) * Math.exp(-Math.max(0, t - full) / 0.55) * (1 - smooth((t - 1.9) / 0.8))
      const tone = Math.sin(TAU * 349.2 * t) + 0.35 * Math.sin(TAU * 523.9 * t) + 0.1 * Math.sin(TAU * 698.9 * t)
      put(Math.round(from * RATE) + i, 0.018 * level * tone)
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

  const out = createStereo(duration)
  for (const add of [addPetal, addLaptop, addLid, addBook, addMug, addJournal, addGlasses, addScreen, addSea]) add(out)
  finish(out, INTRO_PEAK, START_FADE, END_FADE)
  limit(out, INTRO_LIMIT)
  return toWav(out, RATE)
}

// Лепесток под пальцем: мягкое касание без щелчка
function select(): ArrayBuffer {
  const out = createStereo(SELECT_DURATION)
  createFoley(SEED).addHit(out, {
    at: 0.004, gain: 1, pan: 0, attack: 0.016,
    bursts: [{ hz: 480, q: 0.7, decay: 0.03, gain: 1 }],
    modes: [{ hz: 349, decay: 0.045, gain: 0.4 }, { hz: 523, decay: 0.03, gain: 0.12 }],
  })
  finish(out, SELECT_PEAK, 0.004, SELECT_FADE)
  return toWav([out[0]], RATE)
}

export const BLOSSOM_SOUNDS = { select, intro } satisfies SoundMakers
