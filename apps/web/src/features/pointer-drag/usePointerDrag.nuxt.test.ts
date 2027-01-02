import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope, nextTick, ref } from 'vue'
import { usePointerDrag } from './index'

type Card = { id: string }
const CARD: Card = { id: 'Марс' }
const BASKET_TOP = 100

let scope: EffectScope
let isLocked = ref(false)
const onLift = vi.fn()
const onDrop = vi.fn()

function setup() {
  scope = effectScope()
  return scope.run(() =>
    usePointerDrag<Card, string, number>({
      isLocked,
      measure: () => BASKET_TOP,
      hitTest: (point, top) => (point.y >= top ? 'корзина' : null),
      onLift,
      onDrop,
    }),
  )!
}

const pointer = (type: string, x: number, y: number, extra: PointerEventInit = {}) =>
  new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', cancelable: true, ...extra })
const send = (type: string, x: number, y: number, extra?: PointerEventInit) => window.dispatchEvent(pointer(type, x, y, extra))

beforeEach(() => {
  isLocked = ref(false)
  onLift.mockReset()
  onDrop.mockReset()
})
afterEach(() => scope.stop())

describe('перетаскивание карточки', () => {
  it('короткий сдвиг — это нажатие: карточка не поднимается и не бросается', () => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 5, 0)
    expect(drag.dragged.value).toBeNull()
    send('pointerup', 5, 0)
    expect(onLift).not.toHaveBeenCalled()
    expect(onDrop).not.toHaveBeenCalled()
    expect(drag.consumeClick()).toBe(false)
  })

  it('поднимается, видит цель под пальцем и падает в неё; click после отпускания гасится один раз', () => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 0, 50)
    expect(drag.dragged.value).toMatchObject(CARD)
    expect(drag.over.value).toBeNull()
    send('pointermove', 0, 150)
    expect(drag.over.value).toBe('корзина')
    send('pointerup', 0, 150)
    expect(onLift).toHaveBeenCalledExactlyOnceWith(CARD)
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(CARD, 'корзина')
    expect(drag.dragged.value).toBeNull()
    expect(drag.consumeClick()).toBe(true)
    expect(drag.consumeClick()).toBe(false)
  })

  it('мимо цели — onDrop без цели', () => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 0, 50)
    send('pointerup', 0, 50)
    expect(onDrop).toHaveBeenCalledExactlyOnceWith(CARD, null)
  })

  it('второй палец карточку не двигает и не отпускает', () => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 0, 50)
    drag.startPress(pointer('pointerdown', 0, 0, { pointerId: 2 }), { id: 'Луна' })
    send('pointermove', 0, 150, { pointerId: 2 })
    send('pointerup', 0, 150, { pointerId: 2 })
    expect(onDrop).not.toHaveBeenCalled()
    expect(drag.dragged.value).toMatchObject(CARD)
    expect(drag.over.value).toBeNull()
  })

  it.each([
    ['Escape', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
    ['жест забрал браузер', () => send('pointercancel', 0, 150)],
    ['окно потеряло фокус', () => window.dispatchEvent(new Event('blur'))],
  ])('%s: карточка возвращается, ответ не меняется', (_name, interrupt) => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 0, 150)
    interrupt()
    expect(drag.dragged.value).toBeNull()
    send('pointerup', 0, 150)
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('время вышло посреди жеста: карточка возвращается, новая не поднимается', async () => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 0, 150)
    isLocked.value = true
    await nextTick()
    expect(drag.dragged.value).toBeNull()
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    send('pointermove', 0, 150)
    send('pointerup', 0, 150)
    expect(drag.dragged.value).toBeNull()
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('правая кнопка мыши не поднимает карточку', () => {
    const drag = setup()
    drag.startPress(pointer('pointerdown', 0, 0, { pointerType: 'mouse', button: 2 }), CARD)
    send('pointermove', 0, 150)
    expect(drag.dragged.value).toBeNull()
  })

  it('прокрутка страницы пальцем выключена, только пока карточка в руке', () => {
    const drag = setup()
    const isScrollBlocked = () => !window.dispatchEvent(new Event('touchmove', { cancelable: true }))
    drag.startPress(pointer('pointerdown', 0, 0), CARD)
    expect(isScrollBlocked()).toBe(false)
    send('pointermove', 0, 150)
    expect(isScrollBlocked()).toBe(true)
    send('pointerup', 0, 150)
    expect(isScrollBlocked()).toBe(false)
  })
})
