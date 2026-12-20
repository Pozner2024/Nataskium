import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { PLAYER_SCROLL_KEY } from '@/features/play-session'
import { usePuzzleDrag } from './usePuzzleDrag'

function createDragHarness(scroller: HTMLElement | null) {
  const select = vi.fn()
  const place = vi.fn()
  let drag!: ReturnType<typeof usePuzzleDrag>

  const Host = defineComponent({
    setup() {
      const board = ref<SVGSVGElement | null>(null)
      drag = usePuzzleDrag(board, select, place)
      return () => null
    },
  })

  const wrapper = mount(Host, {
    global: {
      provide: scroller ? { [PLAYER_SCROLL_KEY]: ref(scroller) } : {},
    },
  })
  return { drag, select, place, unmount: () => wrapper.unmount() }
}

function makePointerEvent(target: HTMLElement, x: number, y: number, pointerId = 1) {
  return {
    isPrimary: true,
    button: 0,
    pointerId,
    clientX: x,
    clientY: y,
    currentTarget: target,
  } as unknown as PointerEvent
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('usePuzzleDrag', () => {
  it('не блокирует следующие перетаскивания и клики, если setPointerCapture бросает', () => {
    const { drag, select, unmount } = createDragHarness(null)
    try {
      const brokenButton = document.createElement('button')
      brokenButton.setPointerCapture = () => {
        throw new DOMException('Invalid pointerId', 'NotFoundError')
      }

      drag.start(makePointerEvent(brokenButton, 100, 100, 1), 0)
      drag.move(makePointerEvent(brokenButton, 120, 120, 1))
      expect(drag.ghost.value).toBeNull()
      expect(select).not.toHaveBeenCalled()
      expect(drag.isDragClick({ detail: 1 } as MouseEvent)).toBe(false)

      const workingButton = document.createElement('button')
      workingButton.setPointerCapture = vi.fn()
      drag.start(makePointerEvent(workingButton, 100, 100, 2), 1)
      drag.move(makePointerEvent(workingButton, 120, 120, 2))
      expect(drag.ghost.value?.index).toBe(1)
      expect(select).toHaveBeenCalledWith(1)
    } finally {
      unmount()
    }
  })

  it('запускает RAF-автоскролл только в верхней зоне при scrollTop > 0 и кеширует границу контейнера', () => {
    const scroller = document.createElement('div')
    scroller.scrollTop = 20
    const getRect = vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({
      top: 100,
    } as DOMRect)

    const pendingFrames: FrameRequestCallback[] = []
    let frameId = 0
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      pendingFrames.push(cb)
      frameId += 1
      return frameId
    })
    const cancelRaf = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {
      pendingFrames.length = 0
    })

    const { drag, unmount } = createDragHarness(scroller)
    try {
      const button = document.createElement('button')
      button.setPointerCapture = vi.fn()

      // Начинаем перетаскивание ниже верхней зоны (top 100 + edge 64 = 164): RAF не запускается.
      drag.start(makePointerEvent(button, 100, 250, 1), 0)
      drag.move(makePointerEvent(button, 100, 220, 1))
      expect(getRect).toHaveBeenCalledOnce()
      expect(raf).not.toHaveBeenCalled()

      // Заходим в верхнюю зону (y < 164): RAF запускается и скроллит вверх.
      drag.move(makePointerEvent(button, 100, 150, 1))
      expect(raf).toHaveBeenCalledTimes(1)
      expect(getRect).toHaveBeenCalledOnce()

      pendingFrames.shift()?.(16)
      expect(scroller.scrollTop).toBe(10)
      expect(raf).toHaveBeenCalledTimes(2)

      // Выходим из зоны: запланированный кадр отменяется.
      drag.move(makePointerEvent(button, 100, 200, 1))
      expect(cancelRaf).toHaveBeenCalledWith(2)
      expect(pendingFrames).toHaveLength(0)

      // Снова заходим в зону и доскролливаем до 0: цикл останавливается сам.
      drag.move(makePointerEvent(button, 100, 150, 1))
      expect(raf).toHaveBeenCalledTimes(3)
      pendingFrames.shift()?.(32)
      expect(scroller.scrollTop).toBe(0)
      expect(raf).toHaveBeenCalledTimes(3)
      expect(getRect).toHaveBeenCalledOnce()
    } finally {
      unmount()
    }
  })

  it('прокручивает контейнер вниз у нижнего края и останавливается в конце прокрутки', () => {
    const scroller = document.createElement('div')
    scroller.scrollTop = 0
    Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true })
    Object.defineProperty(scroller, 'scrollHeight', { value: 420, configurable: true })
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 500,
    } as DOMRect)

    const pendingFrames: FrameRequestCallback[] = []
    let frameId = 0
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      pendingFrames.push(cb)
      frameId += 1
      return frameId
    })

    const { drag, unmount } = createDragHarness(scroller)
    try {
      const button = document.createElement('button')
      button.setPointerCapture = vi.fn()

      drag.start(makePointerEvent(button, 100, 300, 1), 0)
      // Нижняя зона: bottom 500 - edge 64 = 436.
      drag.move(makePointerEvent(button, 100, 450, 1))
      expect(raf).toHaveBeenCalledTimes(1)

      pendingFrames.shift()?.(16)
      expect(scroller.scrollTop).toBe(10)
      expect(raf).toHaveBeenCalledTimes(2)

      pendingFrames.shift()?.(32)
      expect(scroller.scrollTop).toBe(20)
      // Достигли scrollHeight - clientHeight = 20: следующий кадр не планируется.
      expect(raf).toHaveBeenCalledTimes(2)
    } finally {
      unmount()
    }
  })

  it('останавливает RAF, если браузер зажал scrollTop на дробной границе', () => {
    const scroller = document.createElement('div')
    Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true })
    Object.defineProperty(scroller, 'scrollHeight', { value: 420, configurable: true })
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => 18.5,
      set: () => {},
      configurable: true,
    })
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 500,
    } as DOMRect)

    const pendingFrames: FrameRequestCallback[] = []
    let frameId = 0
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      pendingFrames.push(cb)
      frameId += 1
      return frameId
    })

    const { drag, unmount } = createDragHarness(scroller)
    try {
      const button = document.createElement('button')
      button.setPointerCapture = vi.fn()

      drag.start(makePointerEvent(button, 100, 300, 1), 0)
      drag.move(makePointerEvent(button, 100, 450, 1))
      expect(raf).toHaveBeenCalledTimes(1)

      pendingFrames.shift()?.(16)
      expect(raf).toHaveBeenCalledTimes(1)
    } finally {
      unmount()
    }
  })
})
