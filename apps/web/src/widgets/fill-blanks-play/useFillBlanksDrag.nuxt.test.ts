import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { effectScope, ref, type Ref } from 'vue'
import type { DropTarget } from './types'
import { useFillBlanksDrag, type DragSource } from './useFillBlanksDrag'

const POINTER_ID = 1
const SOURCE = { word: 0, from: null }

// Контейнер высотой 400 (top 100, bottom 500), лоток заканчивается на 200: зона автопрокрутки 200..500, край 64 пикселя
const CONTAINER = { top: 100, bottom: 500 }
const TRAY_BOTTOM = 200
const MIDDLE_Y = 350
const NEAR_BOTTOM_Y = 495
const NEAR_TOP_Y = 205
const ABOVE_TRAY_Y = 150

function rect(top: number, bottom: number, left = 0, right = 300): DOMRect {
  return { top, bottom, left, right, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }
}

function element(top: number, bottom: number, left = 0, right = 300): HTMLElement {
  const node = document.createElement('div')
  node.getBoundingClientRect = () => rect(top, bottom, left, right)
  return node
}

function press(chip: HTMLElement, y: number, x = 10): void {
  drag.startPress(
    { pointerType: 'touch', button: 0, pointerId: POINTER_ID, clientX: x, clientY: y, currentTarget: chip } as unknown as PointerEvent,
    SOURCE,
  )
}

function move(y: number, x = 10): void {
  window.dispatchEvent(new PointerEvent('pointermove', { pointerId: POINTER_ID, clientX: x, clientY: y, cancelable: true }))
}

// Один кадр requestAnimationFrame
function frame(): void {
  vi.advanceTimersToNextFrame()
}

type Drag = ReturnType<typeof useFillBlanksDrag>
let drag: Drag
let scope: ReturnType<typeof effectScope>
let container: HTMLElement
let containerScrollBy: ReturnType<typeof vi.fn>
let windowScrollBy: ReturnType<typeof vi.spyOn>
let scrollContainer: Ref<HTMLElement | null>
let isLocked: Ref<boolean>
let onDrop: Mock<(source: DragSource, target: DropTarget | null) => void>

function setup(
  options: {
    container?: boolean
    trayRect?: [number, number, number, number]
    footerRect?: [number, number, number, number] | null
    blanks?: HTMLElement[]
  } = {},
): HTMLElement {
  const [tTop, tBottom, tLeft, tRight] = options.trayRect ?? [0, TRAY_BOTTOM, 0, 300]
  const tray = element(tTop, tBottom, tLeft, tRight)
  const footer = options.footerRect ? element(...options.footerRect) : null
  const chip = element(0, 40)
  scope = effectScope()
  scope.run(() => {
    drag = useFillBlanksDrag({
      tray: ref(tray),
      footer: footer ? ref(footer) : null,
      scrollContainer: options.container === false ? null : scrollContainer,
      blanks: () => options.blanks ?? [],
      isLocked,
      onLift: vi.fn(),
      onDrop,
    })
  })
  return chip
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'] })
  container = element(CONTAINER.top, CONTAINER.bottom)
  containerScrollBy = vi.fn()
  container.scrollBy = containerScrollBy as unknown as HTMLElement['scrollBy']
  scrollContainer = ref(container)
  isLocked = ref(false)
  onDrop = vi.fn<(source: DragSource, target: DropTarget | null) => void>()
  windowScrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined)
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useFillBlanksDrag: автопрокрутка слота проигрывателя', () => {
  it('у нижнего края контейнера листает контейнер вниз, а не окно', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(NEAR_BOTTOM_Y)
    frame()

    expect(drag.dragged.value).not.toBeNull()
    expect(containerScrollBy).toHaveBeenCalled()
    expect(containerScrollBy.mock.calls[0]?.[1]).toBeGreaterThan(0)
    expect(windowScrollBy).not.toHaveBeenCalled()
  })

  it('в полосе сразу под лотком листает контейнер вверх', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(NEAR_TOP_Y)
    frame()

    expect(containerScrollBy.mock.calls[0]?.[1]).toBeLessThan(0)
    expect(windowScrollBy).not.toHaveBeenCalled()
  })

  it('в середине зоны прокрутки нет', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(MIDDLE_Y)
    frame()

    expect(containerScrollBy).not.toHaveBeenCalled()
    expect(windowScrollBy).not.toHaveBeenCalled()
  })

  it('над лотком прокрутки нет: ни на телефоне сверху, ни в левой колонке на широком экране', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(ABOVE_TRAY_Y)
    frame()
    expect(containerScrollBy).not.toHaveBeenCalled()
    scope.stop()

    // Широкий экран: левая колонка банка (left 0..220, top 100..500)
    const wideChip = setup({ trayRect: [100, 500, 0, 220] })
    press(wideChip, MIDDLE_Y, 100)
    move(NEAR_BOTTOM_Y, 100)
    frame()
    expect(containerScrollBy).not.toHaveBeenCalled()
  })

  it('палец стоит, а кадры идут: прокрутка продолжается каждый кадр', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(NEAR_BOTTOM_Y)
    frame()
    frame()
    frame()

    expect(containerScrollBy).toHaveBeenCalledTimes(3)
  })

  it('без scrollContainer листается окно', () => {
    const chip = setup({ container: false })
    press(chip, MIDDLE_Y)
    move(window.innerHeight - 1)
    frame()

    expect(windowScrollBy).toHaveBeenCalled()
    expect(containerScrollBy).not.toHaveBeenCalled()
  })

  it('контейнер ещё не смонтирован (ref пуст): листается окно', () => {
    scrollContainer.value = null
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(window.innerHeight - 1)
    frame()

    expect(windowScrollBy).toHaveBeenCalled()
    expect(containerScrollBy).not.toHaveBeenCalled()
  })

  it('пропуск под нижней полосой footer не срабатывает как цель сброса', () => {
    const blank = element(420, 480, 260, 420)
    const chip = setup({ trayRect: [100, 400, 0, 220], footerRect: [450, 520, 0, 800], blanks: [blank] })
    press(chip, 300, 100)
    move(465, 320)

    expect(drag.over.value).toBeNull()

    move(435, 320)
    expect(drag.over.value).toEqual({ kind: 'blank', index: 0 })
  })

  it('Escape отменяет жест: кадры больше не листают', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(NEAR_BOTTOM_Y)
    frame()
    containerScrollBy.mockClear()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    frame()
    frame()

    expect(drag.dragged.value).toBeNull()
    expect(containerScrollBy).not.toHaveBeenCalled()
  })

  it('блокировка isLocked отменяет перетаскивание', async () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(NEAR_BOTTOM_Y)
    expect(drag.dragged.value).not.toBeNull()

    isLocked.value = true
    await Promise.resolve()

    expect(drag.dragged.value).toBeNull()
  })

  it('тап без сдвига (< 8px): перетаскивания и прокрутки нет', () => {
    const chip = setup()
    press(chip, MIDDLE_Y)
    move(MIDDLE_Y + 2)
    frame()

    expect(drag.dragged.value).toBeNull()
    expect(containerScrollBy).not.toHaveBeenCalled()
  })
})
