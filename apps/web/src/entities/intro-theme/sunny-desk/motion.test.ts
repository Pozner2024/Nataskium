import { describe, expect, it } from 'vitest'
import { motion, type ItemName } from './motion'

const { frame, contacts, duration } = motion
const PHONE = motion.phoneAspect
const TALL_PHONE = 390 / 844
const LAPTOP = 16 / 9
const FRAME_SECONDS = 1 / 60
const FALLING: ItemName[] = ['base', 'mouse', 'book0', 'coaster', 'mug']
const times = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / FRAME_SECONDS) }, (_, i) => from + i * FRAME_SECONDS)
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)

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

describe('«Солнечный стол»: движение', () => {
  it('камера телефона 9:16 — как в утверждённом прототипе', () => {
    const start = frame(0, PHONE)
    const orbit = frame(6.7, PHONE)
    expect(start.lens).toBeCloseTo(Math.tan(Math.PI / 6), 12)
    start.eye.forEach((x, i) => expect(x).toBeCloseTo([60.470584334, 44.022658563, -97.132361231][i]!, 6))
    orbit.eye.forEach((x, i) => expect(x).toBeCloseTo([91.522516894, 56.929821712, 14.806907579][i]!, 6))
  })

  it('каждый предмет касается стола в своё время и дальше стоит', () => {
    const height = (name: ItemName, t: number) => frame(t, PHONE).items[name][1]
    const touches: [ItemName, number][] = [['mouse', contacts.mouse], ['coaster', contacts.coaster], ['mug', contacts.mug]]
    for (const [name, contact] of touches) {
      expect(height(name, contact - 0.1)).toBeGreaterThan(0.5)
      expect(height(name, contact)).toBeCloseTo(0, 9)
      expect(height(name, duration)).toBeCloseTo(0, 9)
    }
  })

  it.each([0.42, TALL_PHONE, 0.75, LAPTOP, 2.164])('пропорции %f: предметы не возникают посреди кадра', (aspect) => {
    for (const name of FALLING) {
      const pose = times(0, 5).map((t) => frame(t, aspect)).find(({ items, hiddenAbove }) => items[name][1] < hiddenAbove)!
      const offset = pose.items[name].slice(0, 3).map((x, i) => x - pose.eye[i]!)
      const height = dot(offset, pose.up) / dot(offset, pose.forward) / pose.lens
      expect(height).toBeGreaterThan(1)
    }
  })

  it('последний кадр целиком внутри дисплея и совпадает с finalView при любых пропорциях', () => {
    for (let aspect = 0.4; aspect < 3; aspect += 0.05) {
      const [left, top, right, bottom] = seenDisplay(aspect)
      const { height, center } = motion.finalView(aspect)
      expect(Math.min(left, top, 1 - right, 1 - bottom)).toBeGreaterThan(0)
      expect((bottom - top) * motion.display[1]).toBeCloseTo(height, 9)
      expect((left + right) / 2).toBeCloseTo(center[0], 9)
      expect((top + bottom) / 2).toBeCloseTo(center[1], 9)
    }
  })

  it('с stillFrom картинка неподвижна', () => {
    const still = { ...frame(motion.stillFrom, LAPTOP), time: 0 }
    expect({ ...frame(duration, LAPTOP), time: 0 }).toEqual(still)
  })

  it('от пропорций камера меняется плавно', () => {
    for (let aspect = 0.45; aspect < 2.2; aspect += 0.002) {
      const [a, b] = [frame(6, aspect), frame(6, aspect + 0.002)]
      expect(Math.hypot(...a.eye.map((x, i) => x - b.eye[i]!))).toBeLessThan(0.5)
    }
  })
})
