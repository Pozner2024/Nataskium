// Звуки «Солнечного стола»: синтез без чужих записей. Моменты берутся из motion.ts
import { createFoley, createPan, createStereo, finish, limit, lowpass, RATE, smooth, TAU, type Stereo } from '../synthesis/foley'
import type { SoundMakers } from '../synthesis/serveSounds'
import { toWav } from '../synthesis/wav'
import { motion } from './motion'

const { contacts, duration } = motion
const SEED = 20_261

// Ноутбук опускается наклонно: сначала край, затем вся плоскость
const LAPTOP_FLAT = 0.075
// Книга опускается мягко, касание одно
const BOOK_TOUCH = 0.05

const INTRO_PEAK = 0.36
const INTRO_LIMIT = 0.212
const EDGE_FADE = 0.03
const END_FADE = 0.9
// Ранние отражения небольшой комнаты: задержка в секундах, громкость, другой канал
const REFLECTIONS = [[0.011, 0.16, true], [0.019, 0.12, false], [0.031, 0.08, true], [0.047, 0.05, false]] as const
const REFLECTION_HZ = 1900

function intro(): ArrayBuffer {
  const { random, addHit, addRub } = createFoley(SEED)
  const vary = (amount: number) => 1 + random() * amount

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

  // Одно мягкое касание почти без удара, слышен в основном шелест страниц
  function addBook(out: Stereo, at: number, index: number) {
    const size = [1, 1.13, 1.07][index]! * vary(0.03)
    const pan = -0.1 + 0.03 * random()
    addHit(out, {
      at: at + BOOK_TOUCH, gain: 0.15 * vary(0.06), pan, attack: 0.026,
      bursts: [{ hz: 700 * size, q: 0.6, decay: 0.045 * vary(0.12), gain: 1 }, { hz: 1300 * size, q: 0.6, decay: 0.03, gain: 0.4 }],
      modes: [],
    })
    addRub(out, { from: at + 0.02, to: at + 0.32, gain: 0.12 * vary(0.15), pan, hz: 2300 * size, q: 0.6, speed: u => smooth(u / 0.3) * (1 - u) ** 2 })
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
    const put = createPan(out, 0)
    const [from, to] = contacts.screen
    const length = 2.6
    for (let i = 0; i < length * RATE; i++) {
      const t = i / RATE
      const level = smooth(t / (to - from)) * Math.exp(-Math.max(0, t - (to - from)) / 0.55) * (1 - smooth((t - 1.9) / 0.7))
      const tone = Math.sin(TAU * 392 * t) + 0.35 * Math.sin(TAU * 588.4 * t) + 0.12 * Math.sin(TAU * 784.9 * t)
      put(Math.round(from * RATE) + i, 0.034 * level * tone)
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
  limit(out, INTRO_LIMIT)
  return toWav(out, RATE)
}

export const SUNNY_DESK_SOUNDS = { intro } satisfies SoundMakers
