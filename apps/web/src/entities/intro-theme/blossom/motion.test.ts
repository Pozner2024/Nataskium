import { describe, expect, it } from 'vitest'
import { motion, type ItemName, type Pose } from './motion'

const { frame, contacts, duration, stillFrom } = motion
const PHONE = motion.phoneAspect
const LAPTOP = 16 / 9
const EDGE = 1e-6
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
const aspects = (step: number) => Array.from({ length: Math.round((2.2 - 0.42) / step) + 1 }, (_, i) => 0.42 + i * step)

// Ширина, высота и глубина предметов
const SIZES = { base: [33.6, 1.7, 22.4], book: [14.7, 2, 19.1], journal: [17.4, 1.4, 12.4], glasses: [14, 1.4, 6], mug: [9, 8.4, 9] } as const
const NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]

function isPointInView({ eye, right, up, forward, lens, aspect }: Pose, point: readonly number[]) {
  const offset = point.map((x, i) => x - eye[i]!)
  const depth = dot(offset, forward)
  return depth > 1 && Math.abs(dot(offset, right)) < depth * lens * aspect && Math.abs(dot(offset, up)) < depth * lens
}

function isItemInView(pose: Pose, name: keyof typeof SIZES) {
  const [x, y, z, yaw] = pose.items[name]
  const [width, height, depth] = SIZES[name]
  const steps = [0, 0.25, 0.5, 0.75, 1]
  return steps.some((u) => steps.some((v) => [0, height].some((h) => {
    const [dx, dz] = [(u - 0.5) * width, (v - 0.5) * depth]
    return isPointInView(pose, [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y + h, z - dx * Math.sin(yaw) + dz * Math.cos(yaw)])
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
  it('предметы не возникают посреди кадра при любых пропорциях', () => {
    const appeared: string[] = []
    for (const aspect of aspects(0.01)) {
      let before = frame(0, aspect).hidden
      for (let t = 0; t < 8; t += 0.01) {
        const { hidden } = frame(t, aspect)
        for (const name of NAMES) {
          if (before.has(name) && !hidden.has(name) && isItemInView(frame(t, aspect), name)) appeared.push(`${name} ${aspect.toFixed(2)}`)
        }
        before = hidden
      }
    }
    expect(appeared).toEqual([])
  })

  it('каждый предмет останавливается к своему касанию и дальше стоит', () => {
    const stops: [ItemName, number][] = [
      ['base', contacts.laptop[1]], ['book', contacts.book[1]], ['mug', contacts.mug], ['journal', contacts.journal[1]], ['glasses', contacts.glasses[1]],
    ]
    for (const aspect of [PHONE, LAPTOP]) {
      const last = frame(duration, aspect).items
      for (const [name, stop] of stops) {
        expect(frame(stop - 0.3, aspect).items[name]).not.toEqual(last[name])
        frame(stop, aspect).items[name].forEach((x, i) => expect(x).toBeCloseTo(last[name][i]!, 9))
      }
    }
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
