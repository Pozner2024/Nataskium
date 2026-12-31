import { describe, expect, it } from 'vitest'
import { DURATION, HANDOFF_SECONDS, MORPHS, PARTING } from './timing'
import { HOURGLASS_UNTIL, momentAt, RISE_FROM, ROUTE_STARTS, SMOKE, WAVE_FROM } from './score'
import { coverLens, LANDSCAPE, PORTRAIT } from './stage'

describe('«Пески времени» кодом: монтаж', () => {
  it('начинается с часов, песок проступает поверх них', () => {
    expect(momentAt(0)).toMatchObject({ clock: 1, mix: 0 })
    expect(momentAt((RISE_FROM + HOURGLASS_UNTIL) / 2).mix).toBeCloseTo(0.5)
    expect(momentAt(HOURGLASS_UNTIL)).toMatchObject({ clock: null, mix: 1 })
  })

  it('камера и номер маршрута только растут', () => {
    let [route, dolly] = [0, 0]
    for (let seconds = 0; seconds <= DURATION; seconds += 1 / 60) {
      const moment = momentAt(seconds)
      expect(moment.route).toBeGreaterThanOrEqual(route)
      expect(moment.dolly).toBeGreaterThanOrEqual(dolly)
      ;[route, dolly] = [moment.route, moment.dolly]
    }
    expect(route).toBe(ROUTE_STARTS.length - 1)
    expect(dolly).toBe(1)
  })

  it('паровоз собран до волны, и дым идёт, пока он ещё стоит', () => {
    const built = momentAt(7)
    expect(built.route).toBe(ROUTE_STARTS.length - 1)
    expect(built.frame).toBe(WAVE_FROM)
    expect(momentAt(SMOKE.from).frame).toBeLessThan(WAVE_FROM)
  })

  it('ветер стихает к карточке: последний кадр совпадает с фоном игры', () => {
    expect(momentAt(4).wind).toBe(1)
    expect(momentAt(HANDOFF_SECONDS).wind).toBe(0)
  })

  it('к концу интро песка в кадре нет, остаётся фон игры', () => {
    expect(momentAt(HANDOFF_SECONDS - 0.5).isEmpty).toBe(false)
    expect(momentAt(DURATION).isEmpty).toBe(true)
  })
})

describe('«Пески времени» кодом: хронология', () => {
  it('фигуры не накладываются, карточка появляется после последней', () => {
    MORPHS.slice(1).forEach((morph, i) => expect(morph.from).toBeGreaterThan(MORPHS[i]!.until))
    expect(HANDOFF_SECONDS).toBeGreaterThanOrEqual(MORPHS.at(-1)!.until)
    expect(PARTING.until).toBeLessThanOrEqual(DURATION)
  })
})

describe('«Пески времени» кодом: кадр', () => {
  it.each([[LANDSCAPE, 2.2], [LANDSCAPE, 1.2], [PORTRAIT, 0.45], [PORTRAIT, 0.75]])('обрезка как у background-size: cover', ({ frame }, aspect) => {
    const lens = coverLens(frame, aspect)
    expect(lens.halfWidth / lens.halfHeight).toBeCloseTo(aspect)
    expect(lens.halfWidth).toBeLessThanOrEqual(frame.halfWidth)
    expect(lens.halfHeight).toBeLessThanOrEqual(frame.halfHeight)
  })
})
