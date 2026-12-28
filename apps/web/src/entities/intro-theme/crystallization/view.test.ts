import { describe, expect, it } from 'vitest'
import { cameraAt } from './camera'
import { createCrystals, FLOOR, sizeAt, type Vec } from './crystals'
import { DROP, DURATION, GROWN, HANDOFF_SECONDS, THROUGH } from './timing'
import { basis, boxOf, gameWindow, viewOf } from './view'

const LONGEST_SECONDS = 8
const ASPECTS = [0.46, 0.75, 1, 1.33, 1.78, 2.2]
const crystals = createCrystals()
const hero = crystals[0]!
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('«Кристаллизация»: хронология и рост', () => {
  it('интро не длиннее 8 секунд, задание проступает до конца интро', () => {
    expect(DURATION).toBeLessThanOrEqual(LONGEST_SECONDS)
    expect(HANDOFF_SECONDS).toBeLessThan(DURATION)
    expect(THROUGH.until).toBeLessThan(DURATION)
  })

  it('капля не причина кристаллизации: первый зародыш появляется, когда круги уже затихли', () => {
    expect(Math.min(...crystals.map(({ from }) => from))).toBeGreaterThan(DROP.calm)
  })

  it('кристаллы только растут и к концу роста достигают полного размера', () => {
    for (const crystal of crystals) {
      let last = 0
      for (let seconds = 0; seconds <= DURATION; seconds += 0.05) {
        const size = sizeAt(crystal, seconds)
        expect(size).toBeGreaterThanOrEqual(last)
        last = size
      }
      expect(sizeAt(crystal, GROWN)).toBeCloseTo(crystal.radius)
    }
  })
})

describe('«Кристаллизация»: камера', () => {
  it.each(ASPECTS)('в конце грань крупного кристалла закрывает весь экран (пропорции %f)', (aspect) => {
    const camera = cameraAt(THROUGH.until, aspect, hero)
    const { f, r, u } = basis(camera)
    const { normal, inner } = hero.face
    const centre = hero.face.centre.map((value, k) => value * hero.radius + [...hero.at, FLOOR][k]!) as Vec
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const ray = f.map((value, k) => value + r[k]! * x * camera.tan * aspect + u[k]! * y * camera.tan) as Vec
      const distance = dot(centre.map((value, k) => value - camera.eye[k]!) as Vec, normal) / dot(ray, normal)
      const away = Math.hypot(...ray.map((value, k) => camera.eye[k]! + value * distance - centre[k]!))
      expect(distance).toBeGreaterThan(0)
      expect(away).toBeLessThan(inner * hero.radius)
    }
  })

  it('прямоугольник предмета накрывает все его вершины на экране', () => {
    const [width, height] = [1280, 720]
    for (const seconds of [3, 4.5, 5.6]) {
      const view = viewOf(cameraAt(seconds, width / height, hero), width / height)
      const size = sizeAt(hero, seconds)
      const box = boxOf(view, [...hero.at, FLOOR + size * 0.75], size * 1.15, width, height)!
      for (let i = 0; i < hero.vertices.length; i += 7) {
        const p = [0, 1, 2].map((k) => hero.vertices[i + k]! * size + [...hero.at, FLOOR][k]!)
        const [x, y, , w] = [0, 1, 2, 3].map((k) => view.matrix[k]! * p[0]! + view.matrix[4 + k]! * p[1]! + view.matrix[8 + k]! * p[2]! + view.matrix[12 + k]!)
        expect((x! / w! + 1) * width / 2).toBeGreaterThanOrEqual(box[0] - 1)
        expect((x! / w! + 1) * width / 2).toBeLessThanOrEqual(box[2] + 1)
        expect((y! / w! + 1) * height / 2).toBeGreaterThanOrEqual(box[1] - 1)
        expect((y! / w! + 1) * height / 2).toBeLessThanOrEqual(box[3] + 1)
      }
    }
  })

  it('предмет за спиной камеры и сбоку от кадра не рисуется', () => {
    const view = viewOf({ eye: [0, -10, 0], target: [0, 0, 0], tan: 0.3, focus: 10, blur: 0 }, 1)
    expect(boxOf(view, [0, -20, 0], 1, 100, 100)).toBeNull()
    expect(boxOf(view, [50, 0, 0], 1, 100, 100)).toBeNull()
    expect(boxOf(view, [0, 0, 0], 1, 100, 100)).not.toBeNull()
  })
})

describe('«Кристаллизация»: фон задания', () => {
  it.each(ASPECTS)('кадрируется как картинка с background-size: cover, без искажений (пропорции %f)', (aspect) => {
    const [x, y, shareX, shareY] = gameWindow(aspect)
    const image = aspect <= 1 ? 9 / 16 : 16 / 9
    expect(((x / y) * 4) / 3).toBeCloseTo(aspect)
    expect(Math.max(shareX, shareY)).toBe(1)
    expect((shareX / shareY) * image).toBeCloseTo(aspect)
  })
})
