import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALL_FIGURES } from './figures'
import type { Film } from './film'
import { createReactions } from './reactions'
import type { WingPose } from './wingLayer'

const { draw, dispose, capture, landFilm } = vi.hoisted(() => ({ draw: vi.fn(), dispose: vi.fn(), capture: vi.fn(), landFilm: vi.fn() }))
vi.mock('./wingLayer', () => ({ createWingLayer: () => ({ resize: capture, draw, dispose }) }))

const FLAP_MS = 700
const LONGEST_PAUSE_MS = 5400
const ALL_GONE_MS = 5000
// Крайние бабочки разворота, которые не закрывает карточка посередине
const OUTER = [0, 2, 4, 7, 9, 11]
const CARD = new DOMRect(400, 100, 480, 520)

let hidden = false
let viewWidth = 1280
let isReduced = false
let mediaListener: (() => void) | undefined
let reactions: ReturnType<typeof createReactions> | undefined

function prepare(card: DOMRect | null = CARD) {
  const view = document.createElement('canvas')
  Object.defineProperties(view, { clientWidth: { get: () => viewWidth }, clientHeight: { value: 720 } })
  view.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 720)
  reactions = createReactions({ view, resize: vi.fn(), land: landFilm } as unknown as Film, new Image(), () => card)
  return reactions
}

function create(card?: DOMRect | null) {
  const created = prepare(card)
  created.land()
  return created
}

const lastDraw = () => draw.mock.lastCall as [number, WingPose[]]

function flownFigure() {
  vi.advanceTimersByTime(100)
  return lastDraw()[1][0]?.figure.index
}

describe('createReactions', () => {
  beforeEach(() => {
    hidden = isReduced = false
    viewWidth = 1280
    vi.useFakeTimers()
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    vi.spyOn(window, 'matchMedia').mockImplementation(() => ({
      get matches() { return isReduced },
      addEventListener: (_: string, listener: () => void) => { mediaListener = listener },
      removeEventListener: vi.fn(),
    }) as unknown as MediaQueryList)
  })

  afterEach(() => {
    reactions?.dispose()
    reactions = undefined
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('под обложкой страница снята и крылья прогреты, до посадки всё неподвижно', () => {
    const { answer, finish, resize } = prepare()
    expect(capture).toHaveBeenCalledOnce()
    expect(lastDraw()[1]).toHaveLength(12)
    draw.mockClear()
    answer()
    finish()
    resize()
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(LONGEST_PAUSE_MS)
    expect(draw).not.toHaveBeenCalled()
    expect(landFilm).not.toHaveBeenCalled()
  })

  it('посадка показывает готовый снимок, страница заново не рисуется', () => {
    const { land } = prepare()
    capture.mockClear()
    land()
    expect(landFilm).toHaveBeenCalledOnce()
    expect(capture).not.toHaveBeenCalled()
    expect(lastDraw()).toEqual([0, []])
  })

  it('размер окна изменился до посадки — страница снимается заново', () => {
    const { land } = prepare()
    capture.mockClear()
    viewWidth = 900
    land()
    expect(capture).toHaveBeenCalledOnce()
  })

  it('на ответы взлетают разные бабочки, пока не побывают в воздухе все открытые', () => {
    const { answer } = create()
    const flown = OUTER.map(() => {
      answer()
      const figure = flownFigure()
      vi.advanceTimersByTime(FLAP_MS)
      return figure
    })
    expect(flown.toSorted((a, b) => a! - b!)).toEqual(OUTER)
  })

  it('новая колода не начинается с той же бабочки', () => {
    const { answer } = create()
    let previous: number | undefined
    for (let i = 0; i < OUTER.length * 4; i++) {
      answer()
      const figure = flownFigure()
      expect(figure).not.toBe(previous)
      previous = figure
      vi.advanceTimersByTime(FLAP_MS)
    }
  })

  it('карточка на весь экран — рисовать нечего', () => {
    const { answer } = create(new DOMRect(0, 0, 1280, 720))
    draw.mockClear()
    answer()
    vi.advanceTimersByTime(FLAP_MS)
    expect(draw).not.toHaveBeenCalled()
  })

  it('после взмаха кадры не рисуются до следующего движения', () => {
    const { answer } = create()
    answer()
    vi.advanceTimersByTime(FLAP_MS)
    expect(lastDraw()).toEqual([0, []])
    draw.mockClear()
    vi.advanceTimersByTime(1000)
    expect(draw).not.toHaveBeenCalled()
  })

  it('в паузе бабочка сама шевелит крыльями', () => {
    create()
    draw.mockClear()
    vi.advanceTimersByTime(LONGEST_PAUSE_MS)
    expect(draw.mock.calls.some(([, poses]) => poses.length === 1)).toBe(true)
  })

  it('перед результатом улетают все, а новое прохождение возвращает их', () => {
    const { finish, reset, answer } = create()
    answer()
    vi.advanceTimersByTime(200)
    finish()
    vi.advanceTimersByTime(ALL_GONE_MS)
    expect(lastDraw()).toEqual([ALL_FIGURES, []])
    draw.mockClear()
    answer()
    vi.advanceTimersByTime(LONGEST_PAUSE_MS)
    expect(draw).not.toHaveBeenCalled()

    reset()
    expect(lastDraw()).toEqual([0, []])
  })

  it('взлёт начинается с той позы, на которой прервался взмах', () => {
    const { finish, answer } = create()
    answer()
    vi.advanceTimersByTime(200)
    const [, [before]] = lastDraw()
    finish()
    const after = lastDraw()[1].find(({ figure }) => figure.index === before!.figure.index)
    expect(after!.fold).toBeCloseTo(before!.fold, 5)
    expect(after!.y).toBeCloseTo(before!.y, 5)
  })

  it('reduced motion: взмахов нет, перед результатом страница сразу пустая', () => {
    isReduced = true
    const { answer, finish } = create()
    draw.mockClear()
    answer()
    vi.advanceTimersByTime(LONGEST_PAUSE_MS)
    expect(draw).not.toHaveBeenCalled()
    finish()
    expect(draw.mock.calls).toEqual([[ALL_FIGURES, []]])
  })

  it('движение отключили посреди взмаха — бабочка снова на странице', () => {
    const { answer } = create()
    answer()
    vi.advanceTimersByTime(200)
    isReduced = true
    mediaListener!()
    expect(lastDraw()).toEqual([0, []])
  })

  it('в скрытой вкладке ничего не рисуется, после возвращения страница обновляется', () => {
    const { answer } = create()
    answer()
    vi.advanceTimersByTime(100)
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    draw.mockClear()
    vi.advanceTimersByTime(LONGEST_PAUSE_MS)
    expect(draw).not.toHaveBeenCalled()
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    expect(lastDraw()).toEqual([0, []])
  })

  it('после dispose ничего не рисуется', () => {
    const { answer, resize } = create()
    answer()
    reactions!.dispose()
    draw.mockClear()
    answer()
    resize()
    vi.advanceTimersByTime(LONGEST_PAUSE_MS)
    expect(dispose).toHaveBeenCalledOnce()
    expect(draw).not.toHaveBeenCalled()
  })
})
