import { describe, expect, it } from 'vitest'
import { STRIDE } from '../stage/mesh'
import { buildBlossom } from './geometry/build'
import { motion } from './motion'

const { frame, contacts, duration, stillFrom } = motion
const PHONE = motion.phoneAspect
const LAPTOP = 16 / 9
const EDGE = 1e-6
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
const aspects = (step: number) => Array.from({ length: Math.round((2.2 - 0.42) / step) + 1 }, (_, i) => 0.42 + i * step)

const FALLS = { base: contacts.laptop, book: contacts.book, mug: contacts.mug, journal: contacts.journal, pen: contacts.pen, glasses: contacts.glasses } as const
const NAMES = Object.keys(FALLS) as (keyof typeof FALLS)[]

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
  it.each(NAMES)('%s появляется над верхним краем кадра при любых пропорциях', (name) => {
    const [start] = FALLS[name]
    for (const aspect of aspects(0.05)) {
      expect(frame(start - 0.01, aspect).hidden.has(name)).toBe(true)
      const { items, hidden, eye, up, forward, lens } = frame(start, aspect)
      const ray = items[name].slice(0, 3).map((x, i) => x - eye[i]!)
      expect(hidden.has(name)).toBe(false)
      expect(dot(ray, up) / dot(ray, forward)).toBeGreaterThan(lens)
    }
  })

  it.each(NAMES)('%s только падает, касается вовремя и чуть подпрыгивает', (name) => {
    const [start, touch] = FALLS[name]
    const heightAt = (t: number) => frame(t, LAPTOP).items[name][1]
    const rest = heightAt(duration)
    for (let t = start; t < touch - 0.02; t += 0.02) expect(heightAt(t + 0.02)).toBeLessThan(heightAt(t))
    expect(heightAt(touch)).toBeCloseTo(rest, 9)
    expect(heightAt(touch + 0.12) - rest).toBeGreaterThan(0)
    expect(heightAt(touch + 0.12) - rest).toBeLessThan(1.2)
  })

  it('в кадре предметы не проходят сквозь цветы', () => {
    const SIZES = { base: [33.6, 22.4], book: [14.7, 19.1], glasses: [6, 14] } as const
    const { vertices, indices, groups } = buildBlossom()
    const flowers = (['branches', 'vase'] as const).flatMap((name) => {
      const [x, , z] = frame(0, PHONE).items[name]
      const { start, end } = groups.find((group) => group.name === name)!
      return Array.from(indices.subarray(start, end)).filter((_, i) => i % 3 === 0)
        .map((i) => [vertices[i * STRIDE]! + x, vertices[i * STRIDE + 1]!, vertices[i * STRIDE + 2]! + z])
    })
    for (const name of ['base', 'book', 'glasses'] as const) {
      const [width, depth] = SIZES[name]
      for (const aspect of [PHONE, LAPTOP]) {
        for (let t = FALLS[name][0]; t < FALLS[name][1]; t += 0.05) {
          const { items, eye, up, forward, lens } = frame(t, aspect)
          const [x, y, z, yaw] = items[name]
          const touched = flowers.filter((point) => {
            const [dx, dz] = [point[0]! - x, point[2]! - z]
            if (Math.abs(point[1]! - y) > 3) return false
            if (Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) > width / 2 || Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) > depth / 2) return false
            const ray = point.map((value, i) => value - eye[i]!)
            return dot(ray, up) < dot(ray, forward) * lens
          })
          expect(touched.length, `${name}, ${t.toFixed(2)} с`).toBe(0)
        }
      }
    }
  })

  it('чашка ложится на книгу, а ручка на блокнот, когда те уже стоят', () => {
    const REBOUND = 0.24
    expect(contacts.mug[1]).toBeGreaterThan(contacts.book[1] + REBOUND)
    expect(contacts.pen[1]).toBeGreaterThan(contacts.journal[1] + REBOUND)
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
    const { items, tilts, lid } = frame(motion.settled, LAPTOP)
    const last = frame(duration, LAPTOP)
    expect({ items, tilts, lid }).toEqual({ items: last.items, tilts: last.tilts, lid: last.lid })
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
