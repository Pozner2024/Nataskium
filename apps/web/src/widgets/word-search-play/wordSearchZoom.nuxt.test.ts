import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type PlayWordSearchResponse, wordSearchPlayApi } from '@/entities/word-search'
import WordSearchBoard from './components/WordSearchBoard.vue'
import { useWordSearchPlayStore } from './store'
import { fittedCellSize, MIN_COMFORTABLE_CELL_PX } from './useWordSearchZoom'

const SIZE = 12
const PHONE_FRAME = 284
const TABLET_FRAME = 520
const GAME: PlayWordSearchResponse = {
  type: 'wordsearch',
  title: 'Спорт',
  showAnswers: false,
  version: 'v1',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  width: SIZE,
  height: SIZE,
  allowDiagonals: false,
  grid: Array.from({ length: SIZE }, () => [...'ДОСТОПРИМЕЧА']),
  wordCount: 3,
}

async function mountBoard(frameWidth: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(frameWidth)
  await useWordSearchPlayStore().load({ kind: 'share', token: 'abcdefghijklmnopqrstuv' }, GAME)
  const wrapper = await mountSuspended(WordSearchBoard, { attachTo: document.body })
  await nextTick()
  return wrapper
}

beforeEach(() => {
  useWordSearchPlayStore().dispose()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('размер клетки, которая помещается по ширине', () => {
  it('вычитает поля, рамку и промежутки', () => {
    expect(fittedCellSize(284, 16, 2, 12)).toBeCloseTo(20.5)
    expect(fittedCellSize(10, 16, 2, 12)).toBe(0)
    expect(fittedCellSize(284, 16, 2, 0)).toBe(0)
  })

  it('поле 12×12 на телефоне мельче удобного, 6×6 — нет', () => {
    expect(fittedCellSize(PHONE_FRAME, 16, 2, 12)).toBeLessThan(MIN_COMFORTABLE_CELL_PX)
    expect(fittedCellSize(PHONE_FRAME, 20, 4, 6)).toBeGreaterThanOrEqual(MIN_COMFORTABLE_CELL_PX)
  })
})

describe('кнопка крупных клеток', () => {
  it('на широкой рамке её нет', async () => {
    const wrapper = await mountBoard(TABLET_FRAME)
    expect(wrapper.find('.ws-board__zoom').exists()).toBe(false)
  })

  it('переключает вид, имя постоянное, состояние — aria-pressed, подсказка меняется', async () => {
    const wrapper = await mountBoard(PHONE_FRAME)
    const zoom = wrapper.get('.ws-board__zoom')
    expect(zoom.attributes('aria-label')).toBe('Крупные клетки')
    expect(zoom.attributes('aria-pressed')).toBe('false')
    await zoom.trigger('click')
    expect(zoom.attributes('aria-label')).toBe('Крупные клетки')
    expect(zoom.attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('.ws-board__hint').text()).toContain('Листайте поле')
    await zoom.trigger('click')
    expect(wrapper.find('.ws-board__grid--zoomed').exists()).toBe(false)
  })

  it('выбранная первая буква остаётся после переключения, слово отправляется второй буквой', async () => {
    const check = vi.spyOn(wordSearchPlayApi, 'check').mockResolvedValue({ matched: false })
    const wrapper = await mountBoard(PHONE_FRAME)
    const cells = wrapper.findAll('.ws-board__cell')
    await wrapper.get('.ws-board__zoom').trigger('click')
    await cells[0]!.trigger('click')
    await wrapper.get('.ws-board__zoom').trigger('click')
    expect(cells[0]!.classes()).toContain('ws-board__cell--anchor')
    await wrapper.get('.ws-board__zoom').trigger('click')
    await cells[3]!.trigger('click')
    expect(check).toHaveBeenCalledOnce()
    expect(JSON.stringify(check.mock.calls[0])).toContain('"endCol":3')
  })

  it('поворот: на широкой рамке крупный вид выключается, при возврате остаётся обычный', async () => {
    let resize = () => {}
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) {
        resize = callback
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    })
    const wrapper = await mountBoard(PHONE_FRAME)
    await wrapper.get('.ws-board__zoom').trigger('click')
    await wrapper.findAll('.ws-board__cell')[3]!.trigger('click')

    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(TABLET_FRAME)
    resize()
    await nextTick()
    expect(wrapper.find('.ws-board__zoom').exists()).toBe(false)
    expect(wrapper.find('.ws-board__grid--zoomed').exists()).toBe(false)
    expect(wrapper.findAll('.ws-board__cell')[3]!.classes()).toContain('ws-board__cell--anchor')

    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(PHONE_FRAME)
    resize()
    await nextTick()
    expect(wrapper.get('.ws-board__zoom').attributes('aria-pressed')).toBe('false')
  })

  it('в крупном виде стрелки двигают остановку Tab, за край не выходят, Enter выбирает буквы', async () => {
    const check = vi.spyOn(wordSearchPlayApi, 'check').mockResolvedValue({ matched: false })
    const wrapper = await mountBoard(PHONE_FRAME)
    await wrapper.get('.ws-board__zoom').trigger('click')
    const cells = wrapper.findAll('.ws-board__cell')
    const focused = () => cells.findIndex(cell => cell.attributes('tabindex') === '0')
    const press = (key: string) => cells[focused()]!.trigger('keydown', { key })
    await press('ArrowLeft')
    await press('ArrowUp')
    expect(focused()).toBe(0)
    await press('Enter')
    await press('ArrowRight')
    await press('ArrowRight')
    expect(focused()).toBe(2)
    await press('Enter')
    expect(check).toHaveBeenCalledOnce()
    expect(JSON.stringify(check.mock.calls[0])).toContain('"endCol":2')
  })

  it('в обычном виде click сам по себе букву не выбирает', async () => {
    const wrapper = await mountBoard(PHONE_FRAME)
    await wrapper.findAll('.ws-board__cell')[0]!.trigger('click')
    expect(wrapper.find('.ws-board__cell--anchor').exists()).toBe(false)
  })
})
