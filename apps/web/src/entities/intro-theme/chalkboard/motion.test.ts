import { describe, expect, it } from 'vitest'
import { camera, chalkAt, chooseLitStars, CLEAN, createDrawing, DURATION, LAST_STROKE, STAR_COUNT, starLayout, starProgress, TOUCH } from './motion'
import { prepareMarks } from './powder'
import { shadowBounds } from './shaders'

const points = createDrawing()

describe('Меловая доска', () => {
  it('в момент каждой отметки кончик мела касается доски точно в конце штриха', () => {
    expect(chalkAt(points, 0).count).toBe(0)
    expect(points[0]!.time).toBe(TOUCH)
    expect(points.at(-1)!.time).toBe(LAST_STROKE)
    const mismatch = points.findIndex(({ x, y, time }, index) => {
      const tip = chalkAt(points, time)
      return !tip.visible || tip.count !== index + 1 || tip.lift !== 0 || tip.x !== x || tip.y !== y
    })
    expect(mismatch).toBe(-1)
  })

  it('между штрихами мел приподнимается и не соединяет рисунки', () => {
    const jumps = points.flatMap((point, index) => point.start && index > 0 ? [index] : [])
    expect(jumps.length).toBeGreaterThan(0)
    for (const index of jumps) {
      const halfway = (points[index - 1]!.time + points[index]!.time) / 2
      const tip = chalkAt(points, halfway)
      expect(tip.lift).toBeGreaterThan(0)
      expect(tip.count).toBe(index)
    }
  })

  it('звёзды полностью нарисованы до появления задания и остаются на доске', () => {
    expect(STAR_COUNT).toBe(30)
    expect(chalkAt(points, CLEAN).visible).toBe(false)
    expect(LAST_STROKE).toBeLessThan(DURATION - 0.75)
    for (let index = 0; index < STAR_COUNT; index++) {
      expect(starProgress(index, 0)).toBe(0)
      expect(starProgress(index, LAST_STROKE)).toBe(1)
      expect(starProgress(index, DURATION)).toBe(1)
    }
  })

  it('на узких и широких экранах звёзды оставляют свободный центр', () => {
    for (const aspect of [375 / 812, 768 / 1024, 1920 / 1080]) {
      const { width, height } = camera(0, aspect)
      for (const { route } of starLayout(aspect)) {
        expect(route.every(({ x, y }) => Math.abs(x) < width * .47 && Math.abs(y) < height * .44)).toBe(true)
        expect(route.every(({ y }) => y < -height * .22 || y > height * .22)).toBe(true)
      }
    }
  })

  it('ответ включает три–пять неповторяющихся звёзд и в следующей группе они не повторяются', () => {
    const first = chooseLitStars([], () => .9)
    const second = chooseLitStars(first, () => .4)
    expect(first).toHaveLength(5)
    expect(second).toHaveLength(4)
    expect(new Set(first).size).toBe(first.length)
    expect(first.some((id) => second.includes(id))).toBe(false)
  })

  it('при SVG-рисунке буфер штрихов не готовится, а крошки мела не меняются', () => {
    const full = prepareMarks(points, false)
    const svg = prepareMarks(points, false, false)
    expect(svg.marks).toHaveLength(0)
    expect(svg.dust).toEqual(full.dust)
  })

  it('границы тени включают меловой контакт и полутень на всей длине мела', () => {
    for (const lift of [0, 22, 92, 133]) {
      for (const heading of [-Math.PI / 2, 0, Math.PI / 2]) {
        const cosine = Math.cos(heading)
        const sine = Math.sin(heading)
        const tiltCosine = Math.cos(.81)
        const tiltSine = Math.sin(.81)
        const bounds = shadowBounds(0, 0, lift, cosine, sine, tiltCosine, tiltSine)
        const ax = .34 * (lift + 2.4) + 8.5 * .81 * cosine
        const ay = .94 * (lift + 2.4) + 8.5 * .81 * sine
        const bx = ax + (cosine * tiltCosine + .34 * tiltSine) * 7.9 * 8.5
        const by = ay + (sine * tiltCosine + .94 * tiltSine) * 7.9 * 8.5
        const border = Math.max(8.5 * 1.65 + lift, 8.5 * 1.06 + 4.8 + (lift + tiltSine * 8.5 * 8.5) * .39)
        expect(bounds.left).toBeLessThan(Math.min(ax, bx) - border)
        expect(bounds.right).toBeGreaterThan(Math.max(ax, bx) + border)
        expect(bounds.top).toBeLessThan(Math.min(ay, by) - border)
        expect(bounds.bottom).toBeGreaterThan(Math.max(ay, by) + border)
      }
    }
  })

  it('на слабом устройстве меньше частиц, штрихи и время рисования сохраняются', () => {
    const full = prepareMarks(points, false)
    const light = prepareMarks(points, true)
    expect(light.dust.length).toBeGreaterThan(0)
    expect(light.dust.length).toBeLessThan(full.dust.length)
    expect(light.marks).toEqual(full.marks)
  })
})
