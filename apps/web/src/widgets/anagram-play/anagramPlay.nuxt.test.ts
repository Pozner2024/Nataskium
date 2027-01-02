import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { anagramPlayApi, type PlayAnagramResponse } from '@/entities/anagram'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import AnagramPlay from './AnagramPlay.vue'
import { useAnagramPlayStore } from './store'
import { useAnagramDrag, type LetterDragSource, type LetterDropTarget } from './useAnagramDrag'

vi.mock('@/entities/quiz', () => ({
  playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() },
}))

vi.mock('@/entities/anagram', () => ({
  anagramPlayApi: { check: vi.fn(), finish: vi.fn() },
}))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const mounted: { unmount: () => void }[] = []

function makeAnagram(overrides: Partial<PlayAnagramResponse> = {}): PlayAnagramResponse {
  return {
    type: 'anagram',
    title: 'Слова',
    showAnswers: true,
    shuffleQuestions: false,
    version: 'v1',
    timer: { mode: 'stopwatch' },
    introTheme: 'nataskium-night',
    items: [
      { letters: ['Т', 'К', 'О'], hint: 'Мурлычет', targetLetters: ['К', 'О', 'Т'] },
      { letters: ['С', 'Д', 'А'], hint: 'Деревья', targetLetters: ['С', 'А', 'Д'] },
    ],
    ...overrides,
  }
}

const FINISH_RESPONSE = {
  result: {
    correctCount: 1,
    partialCount: 0,
    totalCount: 2,
    percent: 50,
    grade: '5',
  },
  review: [
    { correct: true, rightWord: 'КОТ' },
    { correct: false, rightWord: 'САД' },
  ],
}

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect
}

function makeElement(rect: DOMRect): HTMLElement {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => rect
  return el
}

function pointerEvent(type: string, x: number, y: number, pointerId = 1, button = 0): PointerEvent {
  return new PointerEvent(type, {
    clientX: x,
    clientY: y,
    pointerId,
    button,
    pointerType: 'mouse',
    bubbles: true,
    cancelable: true,
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  useAnagramPlayStore().dispose()
  vi.useRealTimers()
})

describe('useAnagramPlayStore', () => {
  it('обрабатывает ошибки загрузки (404, 409, сеть) и retry', async () => {
    const store = useAnagramPlayStore()

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(404))
    await store.load(SOURCE)
    expect(store.status).toBe('notFound')

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(409))
    await store.load(SOURCE)
    expect(store.status).toBe('changed')

    vi.mocked(playApi.get).mockRejectedValueOnce(new Error('network'))
    await store.load(SOURCE)
    expect(store.status).toBe('failed')

    vi.mocked(playApi.get).mockResolvedValueOnce(makeAnagram())
    await store.retry()
    expect(store.status).toBe('ready')
    expect(store.slots).toEqual([null, null, null])
  })

  it('собирает слово, меняет буквы местами в слотах, очищает и проходит проверку с showAnswers: true', async () => {
    const store = useAnagramPlayStore()
    await store.load(SOURCE, makeAnagram({ showAnswers: true }))
    vi.mocked(anagramPlayApi.check)
      .mockResolvedValueOnce({ correct: true, rightWord: 'КОТ' })
      .mockResolvedValueOnce({ correct: false, rightWord: 'САД' })
    vi.mocked(anagramPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    // Сборка слова с перестановкой слотов, удалением и очисткой
    expect(store.placeLetterInFirstEmpty(1)).toBe(true) // К
    expect(store.placeLetterInFirstEmpty(1)).toBe(false) // уже в слоте
    expect(store.placeLetterInFirstEmpty(0)).toBe(true) // Т
    expect(store.placeLetterInFirstEmpty(2)).toBe(true) // О
    expect(store.slots).toEqual([1, 0, 2])
    expect(store.placeLetterAt(2, 1)).toBe(true) // меняет О и Т местами -> К О Т
    expect(store.slots).toEqual([1, 2, 0])
    expect(store.removeLastLetter()).toBe(true)
    expect(store.slots).toEqual([1, 2, null])
    store.clearWord()
    expect(store.slots).toEqual([null, null, null])

    store.placeLetterInFirstEmpty(1)
    store.placeLetterInFirstEmpty(2)
    store.placeLetterInFirstEmpty(0)
    expect(store.canSubmitStep).toBe(true)

    const feedback1 = await store.submitStep()
    expect(feedback1).toEqual({ correct: true, rightWord: 'КОТ' })
    expect(store.isBoardLocked).toBe(true)
    expect(store.removeFromSlot(0)).toBe(false)

    await store.advance()
    expect(store.currentIndex).toBe(1)
    expect(store.slots).toEqual([null, null, null])

    store.placeLetterInFirstEmpty(0)
    store.placeLetterInFirstEmpty(1)
    store.placeLetterInFirstEmpty(2)
    await store.submitStep()
    await store.advance()

    expect(anagramPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: ['КОТ', 'СДА'],
    })
    expect(store.phase).toBe('result')
    expect(store.result).toEqual(FINISH_RESPONSE.result)
    expect(store.review).toHaveLength(2)
  })

  it('при showAnswers: false не вызывает check, сразу переходит к следующему слову и завершает игру', async () => {
    const store = useAnagramPlayStore()
    await store.load(SOURCE, makeAnagram({ showAnswers: false }))
    vi.mocked(anagramPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })

    store.placeLetterInFirstEmpty(1)
    store.placeLetterInFirstEmpty(2)
    store.placeLetterInFirstEmpty(0)
    await store.submitStep()
    expect(anagramPlayApi.check).not.toHaveBeenCalled()
    expect(store.currentIndex).toBe(1)

    store.placeLetterInFirstEmpty(0)
    store.placeLetterInFirstEmpty(2)
    store.placeLetterInFirstEmpty(1)
    await store.submitStep()
    expect(anagramPlayApi.check).not.toHaveBeenCalled()
    expect(store.phase).toBe('result')
    expect(store.review).toBeNull()
  })

  it('expire завершает игру по таймауту, а pauseClock/resumeClock сохраняют время', async () => {
    const store = useAnagramPlayStore()
    await store.load(SOURCE, makeAnagram({ timer: { mode: 'limit', seconds: 20 } }))
    vi.mocked(anagramPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })

    vi.advanceTimersByTime(6000)
    store.pauseClock()
    expect(store.elapsedSeconds).toBe(6)
    vi.advanceTimersByTime(15_000)
    store.resumeClock()
    expect(store.elapsedSeconds).toBeNull()

    await store.expire()
    expect(store.timedOut).toBe(true)
    expect(store.phase).toBe('result')
    expect(anagramPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [null, null],
    })
  })
})

describe('useAnagramDrag', () => {
  it('перетаскивает букву в слот и обратно в банк, гасит клик и отменяется при cancel/lock', async () => {
    const bankEl = makeElement(makeRect(0, 150, 300, 80))
    const slot0 = makeElement(makeRect(0, 0, 60, 60))
    const slot1 = makeElement(makeRect(70, 0, 60, 60))
    const bank = ref<HTMLElement | null>(bankEl)
    const isLocked = ref(false)
    const onDrop = vi.fn<(source: LetterDragSource, target: LetterDropTarget | null) => void>()

    const scope = effectScope()
    try {
      const drag = scope.run(() =>
        useAnagramDrag({
          bank,
          slots: () => [slot0, slot1],
          isLocked,
          onDrop,
        }),
      )!

      // Меньше порога — не поднимает
      drag.startPress(pointerEvent('pointerdown', 20, 180), { letterIndex: 0, fromSlot: null })
      window.dispatchEvent(pointerEvent('pointermove', 23, 183))
      expect(drag.dragged.value).toBeNull()

      // Перенос в слот 1
      window.dispatchEvent(pointerEvent('pointermove', 90, 20))
      expect(drag.over.value).toEqual({ kind: 'slot', index: 1 })
      window.dispatchEvent(pointerEvent('pointerup', 90, 20))
      expect(onDrop).toHaveBeenCalledWith({ letterIndex: 0, fromSlot: null }, { kind: 'slot', index: 1 })
      expect(drag.consumeClick()).toBe(true)
      expect(drag.consumeClick()).toBe(false)

      // Возврат в банк, прерванный pointercancel — onDrop не вызывается
      drag.startPress(pointerEvent('pointerdown', 90, 20), { letterIndex: 0, fromSlot: 1 })
      window.dispatchEvent(pointerEvent('pointermove', 40, 180))
      expect(drag.over.value).toEqual({ kind: 'bank' })
      window.dispatchEvent(new Event('pointercancel'))
      expect(drag.dragged.value).toBeNull()
      expect(onDrop).toHaveBeenCalledTimes(1)

      // Блокировка во время drag отменяет перетаскивание
      drag.startPress(pointerEvent('pointerdown', 20, 180), { letterIndex: 1, fromSlot: null })
      window.dispatchEvent(pointerEvent('pointermove', 20, 20))
      expect(drag.dragged.value).not.toBeNull()
      isLocked.value = true
      await nextTick()
      expect(drag.dragged.value).toBeNull()
    } finally {
      scope.stop()
    }
  })
})

describe('AnagramPlay (тап, клавиатура и результат)', () => {
  it('собирает слова тапом, реагирует на Backspace и Enter, показывает фидбек и итог', async () => {
    vi.mocked(anagramPlayApi.check)
      .mockResolvedValueOnce({ correct: true, rightWord: 'КОТ' })
      .mockResolvedValueOnce({ correct: false, rightWord: 'САД' })
    vi.mocked(anagramPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    const wrapper = await mountSuspended(AnagramPlay, {
      props: { source: SOURCE, initial: makeAnagram({ showAnswers: true }) },
    })
    mounted.push(wrapper)
    await flushPromises()

    // Тап по буквам, Backspace убирает последнюю, тап по слоту убирает букву, затем собираем КОТ
    const tiles = () => wrapper.findAll('.anagram-board__tile')
    const slots = () => wrapper.findAll('.anagram-board__slot')

    await tiles()[1]!.trigger('click') // К
    await tiles()[1]!.trigger('click') // О (теперь на индексе 1 пула: [Т, О])
    expect(slots()[0]!.text()).toBe('К')
    expect(slots()[1]!.text()).toBe('О')

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }))
    await flushPromises()
    expect(slots()[1]!.text()).toBe('')

    await slots()[0]!.trigger('click')
    expect(slots()[0]!.text()).toBe('')

    // Собираем КОТ: буквы в пуле [Т, К, О] -> К (1), затем [Т, О] -> О (1), затем [Т] -> Т (0)
    await tiles()[1]!.trigger('click')
    await tiles()[1]!.trigger('click')
    await tiles()[0]!.trigger('click')

    // Подсветка букв на своих местах при showAnswers: true
    expect(slots().every((slot) => slot.classes().includes('anagram-board__slot--in-place'))).toBe(true)

    // Отправка по Enter
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await flushPromises()
    expect(anagramPlayApi.check).toHaveBeenNthCalledWith(1, SOURCE, {
      version: 'v1',
      index: 0,
      answer: 'КОТ',
    })
    expect(wrapper.find('.anagram-board__feedback--ok').exists()).toBe(true)

    // Переход ко второму слову по Enter
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await flushPromises()

    // Собираем второе слово и проверяем кнопкой
    await tiles()[0]!.trigger('click')
    await tiles()[0]!.trigger('click')
    await tiles()[0]!.trigger('click')
    await wrapper.find('.anagram-board__action').trigger('click')
    await flushPromises()
    expect(anagramPlayApi.check).toHaveBeenNthCalledWith(2, SOURCE, {
      version: 'v1',
      index: 1,
      answer: 'СДА',
    })
    expect(wrapper.find('.anagram-board__feedback--wrong').exists()).toBe(true)

    // Переход к результату
    await wrapper.find('.anagram-board__action').trigger('click')
    await flushPromises()
    expect(anagramPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: ['КОТ', 'СДА'],
    })
    expect(wrapper.find('.anagram-result__percent').text()).toContain('50')
    expect(wrapper.findAll('.anagram-result__item')).toHaveLength(2)
  })
  it('фокус после проверки на «Дальше», после смены слова — на его номере', async () => {
    vi.mocked(anagramPlayApi.check).mockResolvedValueOnce({ correct: true, rightWord: 'КОТ' })
    const wrapper = await mountSuspended(AnagramPlay, { props: { source: SOURCE, initial: makeAnagram() }, attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()
    for (let left = 3; left > 0; left -= 1) await wrapper.get('.anagram-board__tile').trigger('click')
    await wrapper.get('.anagram-board__action').trigger('click')
    await flushPromises()
    const next = wrapper.get<HTMLButtonElement>('.anagram-board__action')
    expect(next.element.disabled).toBe(false)
    expect(document.activeElement).toBe(next.element)

    await next.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.get('.anagram-board__progress').element)
    expect(document.activeElement?.textContent).toContain('Слово 2 из 2')
  })

  it('без показа ответов фокус переходит на номер следующего слова сразу', async () => {
    const wrapper = await mountSuspended(AnagramPlay, {
      props: { source: SOURCE, initial: makeAnagram({ showAnswers: false }) },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()
    for (let left = 3; left > 0; left -= 1) await wrapper.get('.anagram-board__tile').trigger('click')
    await wrapper.get('.anagram-board__action').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.get('.anagram-board__progress').element)
  })
})
