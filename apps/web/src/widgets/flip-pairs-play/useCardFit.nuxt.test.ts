import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useCardFit } from './useCardFit'

const FACE_HEIGHT_PX = 100
const LONG_TEXT_HEIGHT_PX = 120
const SHORT_TEXT_HEIGHT_PX = 20

// В тестовой среде нет раскладки: размеры элементов задаёт тест
const layout = { boardWidth: 360, textHeight: SHORT_TEXT_HEIGHT_PX }
let resize = () => {}
let fontsLoaded = () => {}
const disconnect = vi.fn()

function setSize(element: HTMLElement, sizes: Record<string, () => number>): void {
  for (const [name, get] of Object.entries(sizes)) Object.defineProperty(element, name, { configurable: true, get })
}

function mountBoard() {
  const cards = ref([1])
  const wrapper = mount(defineComponent(() => {
    const board = ref<HTMLElement | null>(null)
    const grid = ref<HTMLElement | null>(null)
    const { startCardFit } = useCardFit(board, grid, null, () => cards.value)

    return () => h('div', { ref: board }, [
      h('div', { ref: grid, class: 'grid', onVnodeMounted: startCardFit }, [
        h('div', { class: 'face' }, [h('span', {
          class: 'flip-pairs-board__text',
          onVnodeMounted: ({ el }) => {
            const text = el as HTMLElement
            const textHeight = () => text.closest<HTMLElement>('.grid')?.dataset.fit === 'large' ? SHORT_TEXT_HEIGHT_PX : layout.textHeight
            setSize(text, {
              offsetHeight: textHeight,
              clientHeight: textHeight,
              scrollHeight: textHeight,
              offsetTop: () => (FACE_HEIGHT_PX - textHeight()) / 2,
            })
            setSize(text.parentElement!, { clientHeight: () => FACE_HEIGHT_PX })
            setSize(text.closest<HTMLElement>('.grid')!.parentElement!, { offsetWidth: () => layout.boardWidth })
          },
        })]),
      ]),
    ])
  }))
  const fit = () => wrapper.find<HTMLElement>('.grid').element.dataset.fit
  return { wrapper, cards, fit }
}

beforeEach(() => {
  layout.boardWidth = 360
  layout.textHeight = SHORT_TEXT_HEIGHT_PX
  disconnect.mockClear()
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback }
    observe() {}
    unobserve() {}
    disconnect = disconnect
  })
  const ready = new Promise<void>((resolve) => { fontsLoaded = resolve })
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } })
})

afterEach(() => {
  Reflect.deleteProperty(document, 'fonts')
  vi.unstubAllGlobals()
})

describe('useCardFit', () => {
  it('короткий текст оставляет обычное поле, длинный выбирает ступень, на которой помещается', () => {
    expect(mountBoard().fit()).toBeUndefined()

    layout.textHeight = LONG_TEXT_HEIGHT_PX
    expect(mountBoard().fit()).toBe('large')
  })

  it('подбирает заново, когда размер поля изменился, и не трогает его, когда размер прежний', () => {
    const { wrapper, fit } = mountBoard()
    layout.textHeight = LONG_TEXT_HEIGHT_PX
    resize()
    expect(fit()).toBeUndefined()

    layout.boardWidth = 320
    resize()
    expect(fit()).toBe('large')

    wrapper.unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it('подбирает заново для нового набора карточек', async () => {
    layout.textHeight = LONG_TEXT_HEIGHT_PX
    const { cards, fit } = mountBoard()
    expect(fit()).toBe('large')

    layout.textHeight = SHORT_TEXT_HEIGHT_PX
    cards.value = [2]
    await nextTick()
    expect(fit()).toBeUndefined()
  })

  it('подбирает заново после загрузки шрифтов', async () => {
    const { fit } = mountBoard()
    layout.textHeight = LONG_TEXT_HEIGHT_PX
    fontsLoaded()
    await document.fonts.ready
    await nextTick()
    expect(fit()).toBe('large')
  })

  it('после ухода с поля загрузка шрифтов ничего не меняет, без document.fonts поле работает', async () => {
    const { wrapper } = mountBoard()
    const grid = wrapper.find<HTMLElement>('.grid').element
    layout.textHeight = LONG_TEXT_HEIGHT_PX
    wrapper.unmount()
    fontsLoaded()
    await document.fonts.ready
    await nextTick()
    expect(grid.dataset.fit).toBeUndefined()

    Object.defineProperty(document, 'fonts', { configurable: true, value: undefined })
    expect(mountBoard().fit()).toBe('large')
  })
})
