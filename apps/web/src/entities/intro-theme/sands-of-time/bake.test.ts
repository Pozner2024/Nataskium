import { describe, expect, it } from 'vitest'
import { bakeEras, RANGE, STRIDE, type Baked } from './bake'
import { cameraAt, HALF_FOV_TAN, monumentsZ } from './camera'
import { ERAS, MORPHS, sweepOf, type Era } from './timing'

const COUNT = 3000
const ASPECTS = { телефон: 375 / 667, планшет: 4 / 3, десктоп: 16 / 9, 'телефон на боку': 844 / 390 }
const MONUMENTS: Era[] = ['pyramid', 'temple', 'castle', 'locomotive']

function bake(aspect: number): Baked {
  const work = bakeEras({ count: COUNT, aspect })
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

function places(baked: Baked, era: Era): [number, number, number][] {
  const data = new Int16Array(baked.grains[era].data)
  return Array.from({ length: COUNT }, (_, i) => [0, 1, 2].map((k) => (data[(i * STRIDE) / 2 + k]! / 32767) * RANGE) as [number, number, number])
}

const rankOf = (baked: Baked, era: Era, i: number) => new Int16Array(baked.grains[era].data)[(i * STRIDE) / 2 + 3]! / 32767
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

describe('«Пески времени»: песчинки', () => {
  const baked = bake(ASPECTS.десктоп)

  it('одни и те же песчинки строят каждую эпоху', () => {
    for (const era of ERAS) expect(baked.grains[era].data.byteLength, era).toBe(COUNT * STRIDE)
    expect(baked.seeds).toHaveLength(COUNT * 4)
  })

  it('песок не проваливается под пол и не выходит за пределы сцены', () => {
    for (const era of ERAS) {
      for (const [x, y, z] of places(baked, era)) {
        expect(y).toBeGreaterThanOrEqual(-0.01)
        expect(Math.max(Math.abs(x), y, Math.abs(z))).toBeLessThan(RANGE)
      }
    }
  })

  it('пирамиду песок насыпает снизу вверх', () => {
    const pyramid = places(baked, 'pyramid')
    const heights = (from: number, to: number) => pyramid.filter((_, i) => rankOf(baked, 'hourglass', i) > from && rankOf(baked, 'hourglass', i) <= to).map(([, y]) => y)
    expect(average(heights(0, 0.15))).toBeLessThan(average(heights(0.4, 0.6)))
    expect(average(heights(0.4, 0.6))).toBeLessThan(average(heights(0.85, 1)))
  })

  it('фронт идёт поперёк кадра: песчинка строит новое сооружение там же, где стояло прежнее', () => {
    const [temple, castle] = [places(baked, 'temple'), places(baked, 'castle')]
    const direction = sweepOf(ERAS.indexOf('temple'))
    const side = (all: [number, number, number][], from: number, to: number) => average(all.filter((_, i) => rankOf(baked, 'temple', i) > from && rankOf(baked, 'temple', i) <= to).map(([x]) => x * direction))
    for (const place of [temple, castle]) expect(side(place, 0, 0.2)).toBeLessThan(side(place, 0.8, 1) - 1)
  })

  it('расчёт повторяется один в один', () => {
    expect(new Uint8Array(bake(ASPECTS.десктоп).grains.castle.data)).toEqual(new Uint8Array(baked.grains.castle.data))
  })
})

describe('«Пески времени»: камера', () => {
  for (const [name, aspect] of Object.entries(ASPECTS)) {
    it(`${name}: сооружения целиком в кадре и достаточно крупные`, () => {
      const baked = bake(aspect)
      const z = monumentsZ(baked, aspect)
      for (const era of MONUMENTS) {
        const { eye, target } = cameraAt(MORPHS.find(({ to }) => to === era)!.until, baked, aspect)
        const forward = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]
        const size = Math.hypot(...forward)
        const [fx, fy, fz] = forward.map((value) => value / size) as [number, number, number]
        const flat = Math.hypot(fx, fz)
        const [rx, rz] = [-fz / flat, fx / flat]
        const up = [-fy * rz, rz * fx - rx * fz, fy * rx].map((value) => value)
        let [widest, highest] = [0, 0]
        for (const [x, y, pz] of places(baked, era)) {
          const [dx, dy, dz] = [x - eye[0], y - eye[1], pz + z - eye[2]]
          const depth = dx * fx + dy * fy + dz * fz
          // Пылинки висят и перед камерой
          if (depth < 1) continue
          const across = Math.abs(dx * rx + dz * rz) / (depth * HALF_FOV_TAN * aspect)
          const along = Math.abs(dx * up[0]! + dy * up[1]! + dz * up[2]!) / (depth * HALF_FOV_TAN)
          widest = Math.max(widest, across)
          highest = Math.max(highest, along)
        }
        expect(Math.max(widest, highest), era).toBeGreaterThan(0.55)
        // Пылинок 0,4 %: их выход за край не считается, поэтому граница мягкая
        const outside = places(baked, era).filter(([x, y, pz]) => {
          const [dx, dy, dz] = [x - eye[0], y - eye[1], pz + z - eye[2]]
          const depth = dx * fx + dy * fy + dz * fz
          return depth < 1 || Math.abs(dx * rx + dz * rz) > depth * HALF_FOV_TAN * aspect || Math.abs(dx * up[0]! + dy * up[1]! + dz * up[2]!) > depth * HALF_FOV_TAN
        })
        expect(outside.length / COUNT, era).toBeLessThan(0.01)
      }
    })
  }
})
