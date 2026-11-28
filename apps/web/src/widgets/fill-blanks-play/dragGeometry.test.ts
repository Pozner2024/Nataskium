import { describe, expect, it } from 'vitest'
import { autoScrollStep, exceedsThreshold, hitTarget, type Rect } from './dragGeometry'

const rect = (top: number, bottom: number, left = 0, right = 360): Rect => ({ top, bottom, left, right })

describe('exceedsThreshold', () => {
  it('сдвиг меньше порога — ещё не перетаскивание', () => {
    expect(exceedsThreshold({ x: 10, y: 10 }, { x: 14, y: 14 }, 8)).toBe(false)
  })

  it('сдвиг на порог и больше — перетаскивание, в любую сторону', () => {
    expect(exceedsThreshold({ x: 10, y: 10 }, { x: 10, y: 18 }, 8)).toBe(true)
    expect(exceedsThreshold({ x: 10, y: 10 }, { x: 2, y: 10 }, 8)).toBe(true)
  })
})

describe('hitTarget', () => {
  const tray = rect(56, 186)
  // Несколько инлайн-пропусков могут стоять в одной строке (разные left/right при одинаковых top/bottom)
  const blanks = [rect(220, 264, 20, 120), rect(220, 264, 180, 280), null, rect(310, 354, 40, 160)]

  it('точка внутри пропуска — его индекс, включая границы и несколько пропусков в одной строке', () => {
    expect(hitTarget({ x: 50, y: 240 }, tray, blanks)).toEqual({ kind: 'blank', index: 0 })
    expect(hitTarget({ x: 180, y: 220 }, tray, blanks)).toEqual({ kind: 'blank', index: 1 })
    expect(hitTarget({ x: 160, y: 354 }, tray, blanks)).toEqual({ kind: 'blank', index: 3 })
  })

  it('промежуток между пропусками и место вне всего — цели нет', () => {
    expect(hitTarget({ x: 150, y: 240 }, tray, blanks)).toBeNull()
    expect(hitTarget({ x: 100, y: 900 }, tray, blanks)).toBeNull()
    expect(hitTarget({ x: 400, y: 240 }, tray, blanks)).toBeNull()
  })

  it('лоток важнее пропуска, уехавшего под него', () => {
    const under = [rect(100, 220)]
    expect(hitTarget({ x: 100, y: 150 }, tray, under)).toEqual({ kind: 'tray' })
    expect(hitTarget({ x: 100, y: 200 }, tray, under)).toEqual({ kind: 'blank', index: 0 })
  })

  it('видимая нижняя полоса footer блокирует пропуск под ней', () => {
    const footer = rect(500, 580)
    const underFooter = [rect(480, 540, 20, 160)]
    expect(hitTarget({ x: 80, y: 520 }, tray, underFooter, footer)).toBeNull()
    expect(hitTarget({ x: 80, y: 490 }, tray, underFooter, footer)).toEqual({ kind: 'blank', index: 0 })
  })

  it('скрытый footer с нулевой площадью не блокирует попадание в пропуск', () => {
    const hiddenFooter = rect(0, 0, 0, 0)
    expect(hitTarget({ x: 0, y: 0 }, null, [rect(0, 40, 0, 100)], hiddenFooter)).toEqual({ kind: 'blank', index: 0 })
  })

  it('без лотка и без размеров слота (не отрисован) — только видимые цели', () => {
    expect(hitTarget({ x: 100, y: 250 }, null, [null, rect(220, 270)])).toEqual({ kind: 'blank', index: 1 })
  })
})

describe('autoScrollStep', () => {
  const zone = { top: 186, bottom: 780 }

  it('в середине экрана — без прокрутки', () => {
    expect(autoScrollStep(480, zone, 60, 20)).toBe(0)
  })

  it('у нижнего края — вниз, ближе к краю быстрее, не больше максимума', () => {
    const near = autoScrollStep(730, zone, 60, 20)
    const nearer = autoScrollStep(770, zone, 60, 20)
    expect(near).toBeGreaterThan(0)
    expect(nearer).toBeGreaterThan(near)
    expect(autoScrollStep(900, zone, 60, 20)).toBe(20)
  })

  it('в полосе под лотком — вверх, у самой границы лотка с максимальной скоростью', () => {
    expect(autoScrollStep(230, zone, 60, 20)).toBeLessThan(0)
    expect(autoScrollStep(186, zone, 60, 20)).toBe(-20)
  })

  it('над лотком прокрутки нет: там слово возвращают', () => {
    expect(autoScrollStep(100, zone, 60, 20)).toBe(0)
  })
})
