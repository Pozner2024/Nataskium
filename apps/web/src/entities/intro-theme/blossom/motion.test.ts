import { describe, expect, it } from 'vitest'
import { motion, type ItemName } from './motion'

const { frame, contacts, duration, stillFrom } = motion
const PHONE = motion.phoneAspect
const LAPTOP = 16 / 9
const EDGE = 1e-6
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
const aspects = (step: number) => Array.from({ length: Math.round((2.2 - 0.42) / step) + 1 }, (_, i) => 0.42 + i * step)

// Ширина и глубина предметов
const SIZES = { base: [33.6, 22.4], book: [14.7, 19.1], journal: [17.4, 12.4], glasses: [6, 14] } as const
const NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]
const START = { base: contacts.laptop[0], book: contacts.book[0], journal: contacts.journal[0], glasses: contacts.glasses[0] }

// Ближайшая к середине стола точка предмета
function reachOf(name: keyof typeof SIZES, t: number) {
  const [x, , z, yaw] = frame(t, LAPTOP).items[name]
  const [width, depth] = SIZES[name]
  const steps = Array.from({ length: 21 }, (_, i) => i / 20 - 0.5)
  return Math.min(...steps.flatMap((u) => steps.map((v) => {
    const [dx, dz] = [u * width, v * depth]
    return Math.hypot(x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw))
  })))
}

// Доли дисплея в углах кадра: луч камеры до плоскости экрана ноутбука
function seenDisplay(aspect: number) {
  const { eye, forward, right, up, lens, lid } = frame(duration, aspect)
  const along = [0, Math.sin(lid), Math.cos(lid)]
  const towards = [0, -Math.cos(lid), Math.sin(lid)]
  const reach = motion.lidHeight * 0.51
  const centre = [0, motion.axle, motion.hinge].map((x, i) => x + along[i]! * reach - towards[i]! * motion.glass)
  const hit = (x: number, y: number) => {
    const ray = forward.map((f, i) => f + x * right[i]! * lens * aspect + y * up[i]! * lens)
    const length = dot(centre.map((c, i) => c - eye[i]!), towards) / dot(ray, towards)
    const point = eye.map((e, i) => e + length * ray[i]! - centre[i]!)
    return [0.5 + point[0]! / motion.display[0], 0.5 - dot(point, along) / motion.display[1]]
  }
  return [...hit(-1, 1), ...hit(1, -1)] as [number, number, number, number]
}

describe('«Цветение»: движение', () => {
  it.each(NAMES)('%s появляется целиком за краем стола и дальше едет по столу', (name) => {
    expect(reachOf(name, START[name])).toBeGreaterThan(motion.rim)
    for (let t = START[name]; t < motion.settled; t += 0.05) expect(frame(t, LAPTOP).items[name][1]).toBe(0)
  })

  it('предмет обрезается по краю стола, пока не остановится', () => {
    for (const [name, [start, stop]] of [['base', contacts.laptop], ['book', contacts.book], ['journal', contacts.journal], ['glasses', contacts.glasses]] as const) {
      expect(frame(start - 0.01, PHONE).hidden.has(name)).toBe(true)
      expect(frame(start, PHONE).entering.has(name)).toBe(true)
      expect(frame(stop - 0.01, PHONE).entering.has(name)).toBe(true)
      expect(frame(stop, PHONE).entering.has(name)).toBe(false)
    }
  })

  it('тень под предметом проступает плавно', () => {
    const STEP = 1 / 60
    for (const name of ['base', 'book', 'mug', 'journal', 'pen', 'glasses'] as const) {
      const shadeAt = (t: number) => frame(t, LAPTOP).contactShade.get(name)!
      expect(shadeAt(0)).toBe(0)
      expect(shadeAt(motion.settled)).toBe(1)
      for (let t = 3; t < motion.settled; t += STEP) expect(shadeAt(t + STEP) - shadeAt(t)).toBeLessThan(0.08)
    }
  })

  it('чашка в начале пути закрыта столом при любых пропорциях', () => {
    const MUG = { radius: 4.5, height: 8.4 }
    for (const aspect of aspects(0.05)) {
      const { eye, items: { mug: [x, y, z] } } = frame(contacts.mug[0], aspect)
      for (let angle = 0; angle < 2 * Math.PI; angle += 0.3) {
        const top = [x + MUG.radius * Math.cos(angle), y + MUG.height, z + MUG.radius * Math.sin(angle)]
        // Где взгляд на верх чашки пересекает столешницу
        const u = eye[1] / (eye[1] - top[1]!)
        expect(Math.hypot(eye[0] + u * (top[0]! - eye[0]), eye[2] + u * (top[2]! - eye[2]))).toBeLessThan(motion.rim)
      }
    }
  })

  it('каждый предмет останавливается к своему касанию и дальше стоит', () => {
    const stops: [ItemName, number][] = [
      ['base', contacts.laptop[1]], ['book', contacts.book[1]], ['mug', contacts.mug[1]], ['journal', contacts.journal[1]], ['glasses', contacts.glasses[1]],
    ]
    for (const aspect of [PHONE, LAPTOP]) {
      const last = frame(duration, aspect).items
      for (const [name, stop] of stops) {
        expect(frame(stop - 0.3, aspect).items[name]).not.toEqual(last[name])
        frame(stop, aspect).items[name].forEach((x, i) => expect(x).toBeCloseTo(last[name][i]!, 9))
      }
    }
  })

  it('лепесток сначала выскальзывает вниз и только потом качается', () => {
    const [, startY] = frame(0, PHONE).items.petal
    for (let t = 1.38; t < 1.68; t += 0.02) {
      const { items, petalPitch, petalTilt } = frame(t, PHONE)
      expect([petalPitch, petalTilt].map(Math.abs)).toEqual([0, 0])
      expect(items.petal[1]).toBeLessThanOrEqual(startY)
    }
    expect(frame(2.2, PHONE).petalPitch).not.toBe(0)
  })

  it('после settled неподвижны все предметы: тень больше не перерисовывается', () => {
    const { items, lid, penRoll } = frame(motion.settled, LAPTOP)
    const last = frame(duration, LAPTOP)
    expect({ items, lid, penRoll }).toEqual({ items: last.items, lid: last.lid, penRoll: last.penRoll })
  })

  it('экран ноутбука включается по порядку: отражение гаснет, темнота, подсветка, картинка', () => {
    const at = (t: number) => {
      const { dark, glow, power } = frame(t, PHONE)
      return [dark, glow, power]
    }
    expect(at(contacts.screenOff[0])).toEqual([0, 0, 0])
    expect(at((contacts.screenOff[1] + contacts.screenGlow[0]) / 2)).toEqual([1, 0, 0])
    expect(at(contacts.screenGlow[1])).toEqual([1, 1, 0])
    expect(at(contacts.picture[1] + EDGE)).toEqual([1, 1, 1])
  })

  it('последний кадр целиком внутри дисплея и совпадает с finalHeight при любых пропорциях', () => {
    for (const aspect of aspects(0.05)) {
      const [left, top, right, bottom] = seenDisplay(aspect)
      expect(Math.min(left, top, 1 - right, 1 - bottom)).toBeGreaterThan(0)
      expect((bottom - top) * motion.display[1]).toBeCloseTo(motion.finalHeight(aspect), 6)
      expect(left + right).toBeCloseTo(1, 6)
      expect(top + bottom).toBeCloseTo(1, 6)
    }
  })

  it('с stillFrom камера неподвижна', () => {
    const { eye, forward, power } = frame(stillFrom, LAPTOP)
    const last = frame(duration, LAPTOP)
    expect({ eye, forward, power }).toEqual({ eye: last.eye, forward: last.forward, power: last.power })
  })

  it('от пропорций камера меняется плавно', () => {
    for (const aspect of aspects(0.002)) {
      const [a, b] = [frame(8, aspect), frame(8, aspect + 0.002)]
      expect(Math.hypot(...a.eye.map((x, i) => x - b.eye[i]!))).toBeLessThan(0.5)
    }
  })
})
