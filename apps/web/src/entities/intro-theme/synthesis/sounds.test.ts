import { describe, expect, it } from 'vitest'
import { motion as blossom } from '../blossom/motion'
import { BLOSSOM_SOUNDS } from '../blossom/sounds'
import { CRYSTALLIZATION_SOUNDS } from '../crystallization/sounds'
import { DURATION } from '../crystallization/timing'
import { MECHANICS_SOUNDS } from '../mechanics/sounds/synthesis'
import { NATURE_OF_LIGHT_SOUNDS } from '../nature-of-light/sounds/synthesis'
import { motion as sunnyDesk } from '../sunny-desk/motion'
import { SUNNY_DESK_SOUNDS } from '../sunny-desk/sounds'
import { beyondThePageClick, butterflyClick, cubeClick } from './softClicks'

const HEADER_BYTES = 44
const MAX_SAMPLE = 32_767

function read(wav: ArrayBuffer) {
  const view = new DataView(wav)
  const samples = new Int16Array(wav.slice(HEADER_BYTES))
  return {
    seconds: (wav.byteLength - HEADER_BYTES) / view.getUint32(28, true),
    peak: samples.reduce((top, value) => Math.max(top, Math.abs(value)), 0) / MAX_SAMPLE,
    last: samples.at(-1),
  }
}

// Длина и пик файлов, которые утверждены на слух
describe('синтезированные звуки повторяют утверждённые', () => {
  it.each([
    ['roll', 0.6], ['lever', 0.65], ['strike', 0.6], ['switch', 0.55], ['card', 0.5], ['select', 0.5], ['correct', 0.5], ['wrong', 0.55],
  ] as const)('«Механика», %s', (name, peak) => {
    const sound = read(MECHANICS_SOUNDS[name]())
    expect(sound.peak).toBeCloseTo(peak, 1)
    expect(sound.last).toBe(0)
  })

  it.each([
    ['beam', 2, 0.16], ['mirror', 2, 0.2], ['prism', 2, 0.2], ['spectrum', 2.47, 0.34], ['merge', 4.02, 0.34], ['bloom', 3.1, 0.26], ['swap-forward', 1.9, 0.03], ['swap-back', 1.9, 0.03],
  ] as const)('«Природа света», %s', (name, seconds, peak) => {
    const sound = read(NATURE_OF_LIGHT_SOUNDS[name]())
    expect(sound.seconds).toBeCloseTo(seconds, 1)
    expect(sound.peak).toBeCloseTo(peak, 2)
    expect(sound.last).toBe(0)
  })

  it('«Кристаллизация», интро', () => {
    const sound = read(CRYSTALLIZATION_SOUNDS.intro())
    expect(sound.seconds).toBeCloseTo(DURATION, 2)
    expect(sound.peak).toBeCloseTo(0.5, 2)
    expect(sound.last).toBe(0)
  })

  it.each([
    ['«Цветение», интро', BLOSSOM_SOUNDS.intro, blossom.duration, 0.145],
    ['«Цветение», выбор ответа', BLOSSOM_SOUNDS.select, 0.26, 0.24],
    ['«Солнечный стол», интро', SUNNY_DESK_SOUNDS.intro, sunnyDesk.duration, 0.2],
    ['«Числовой код», выбор ответа', cubeClick, 0.3, 0.07],
    ['«За пределами страницы», выбор ответа', beyondThePageClick, 0.32, 0.12],
    ['«Бабочка», выбор ответа', butterflyClick, 0.4, 0.09],
  ])('%s', (_name, make, seconds, peak) => {
    const sound = read(make())
    expect(sound.seconds).toBeCloseTo(seconds, 2)
    expect(sound.peak).toBeCloseTo(peak, 2)
    expect(sound.last).toBe(0)
  })
})
