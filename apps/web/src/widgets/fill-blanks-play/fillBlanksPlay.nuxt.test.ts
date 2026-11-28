import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillBlanksPlayApi } from '@/entities/fill-blanks'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import FillBlanksPlay from './FillBlanksPlay.vue'
import { useFillBlanksPlayStore } from './store'

vi.mock('@/entities/fill-blanks', () => ({ fillBlanksPlayApi: { finish: vi.fn() } }))
vi.mock('@/entities/quiz', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/quiz')>()),
  playApi: { get: vi.fn() },
}))

const finish = vi.mocked(fillBlanksPlayApi.finish)
const get = vi.mocked(playApi.get)

const TOKEN = 'abcdefghijklmnopqrstuv'
const SOURCE = { kind: 'share', token: TOKEN } as const
const RESULT = { percent: 50, grade: '3', correctCount: 1, partialCount: 0, totalCount: 2 }
const LONG_WORD = 'с'.repeat(59)
const TEN = 10

function initial(overrides: Partial<{ showAnswers: boolean; segments: string[]; words: string[]; timer: unknown }> = {}) {
  return {
    type: 'fillblanks' as const,
    title: 'Животные',
    showAnswers: overrides.showAnswers ?? true,
    version: 'v1',
    introTheme: 'nataskium-night' as const,
    timer: (overrides.timer ?? { mode: 'none' as const }) as { mode: 'none' },
    segments: overrides.segments ?? ['Кот ', ', а собака ', '.'],
    words: overrides.words ?? ['лает', 'мяукает'],
  }
}

const mounted: { unmount: () => void }[] = []

async function mountPlay(response = initial()) {
  const wrapper = await mountSuspended(FillBlanksPlay, { props: { source: SOURCE, initial: response }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountPlay>>

const poolChip = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('.fill-blanks-board__pool .word-chip').find((chip) => chip.text() === text)!
const slot = (wrapper: Wrapper, index: number) => wrapper.findAll('.blank-slot')[index]!
const live = (wrapper: Wrapper) => wrapper.get('.fill-blanks-board [aria-live="polite"]').text()

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ru-RU'])
})

afterEach(() => {
  vi.restoreAllMocks()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

describe('FillBlanksPlay: доска и безопасный рендер текста', () => {
  it('связный текст с пропусками, слова в лотке в порядке сервера, «Проверить» неактивна', async () => {
    const wrapper = await mountPlay()

    expect(wrapper.get('.fill-blanks-board__passage-text').text()).toBe('Кот , а собака .')
    expect(wrapper.findAll('.blank-slot')).toHaveLength(2)
    expect(wrapper.findAll('.fill-blanks-board__pool .word-chip').map((chip) => chip.text())).toEqual(['лает', 'мяукает'])
    expect(wrapper.get('.fill-blanks-board__check').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.fill-blanks-board__progress').text()).toBe('0 / 2')
    expect(document.activeElement).toBe(wrapper.get('.fill-blanks-board__task').element)
  })

  it('заголовок «Банк слов» подписывает список слов (виден скринридеру)', async () => {
    const wrapper = await mountPlay()

    const title = wrapper.get('.fill-blanks-board__tray-title')
    expect(title.text()).toBe('Банк слов')
    expect(wrapper.get('.fill-blanks-board__pool').attributes('aria-labelledby')).toBe(title.attributes('id'))
  })

  it('граничные и смежные пустые сегменты ["", " a ", "", " b", ""] и переносы строк рендерятся корректно', async () => {
    const wrapper = await mountPlay(
      initial({
        segments: ['', ' a\n', '', ' b', ''],
        words: ['w1', 'w2', 'w3', 'w4'],
      }),
    )

    expect(wrapper.findAll('.blank-slot')).toHaveLength(4)
    expect(wrapper.get('.fill-blanks-board__passage-text').element.textContent).toBe(' a\n b')
  })

  it('HTML-подобные текст и слова выводятся буквально без v-html (элементов <b>/<i>/<script> нет)', async () => {
    const wrapper = await mountPlay(
      initial({
        segments: ['До <i>y</i> ', ' и <script>alert(1)</script> ', '.'],
        words: ['<b>x</b>', 'слово'],
      }),
    )

    expect(wrapper.findAll('.word-chip').map((chip) => chip.text())).toContain('<b>x</b>')
    expect(wrapper.get('.fill-blanks-board__passage-text').text()).toContain('<i>y</i>')
    expect(wrapper.get('.fill-blanks-board__passage-text').text()).toContain('<script>alert(1)</script>')
    expect(wrapper.find('.fill-blanks-board b').exists()).toBe(false)
    expect(wrapper.find('.fill-blanks-board i').exists()).toBe(false)
    expect(wrapper.find('.fill-blanks-board script').exists()).toBe(false)
  })

  it('много пропусков (10) и длинное слово (59 символов) выводятся целиком', async () => {
    const segments = Array.from({ length: TEN + 1 }, (_, i) => (i === 0 ? 'Начало ' : ` сегмент ${i} `))
    const words = [LONG_WORD, ...Array.from({ length: TEN - 1 }, (_, i) => `слово ${i + 2}`)]
    const wrapper = await mountPlay(initial({ segments, words }))

    expect(wrapper.findAll('.blank-slot')).toHaveLength(TEN)
    expect(wrapper.findAll('.word-chip').some((chip) => chip.text() === LONG_WORD)).toBe(true)
    expect(wrapper.get('.fill-blanks-board__progress').text()).toBe(`0 / ${TEN}`)
  })
})

describe('FillBlanksPlay: тап-путь и клавиатура', () => {
  it('тап по слову выбирает его (aria-pressed), объявление и aria-label пропуска обновляются с {word}', async () => {
    const wrapper = await mountPlay()

    await poolChip(wrapper, 'мяукает').trigger('click')

    expect(poolChip(wrapper, 'мяукает').attributes('aria-pressed')).toBe('true')
    expect(live(wrapper)).toBe('Выбрано слово «мяукает». Выберите пропуск.')
    expect(slot(wrapper, 0).get('.blank-slot__drop').attributes('aria-label')).toBe('Пропуск 1: вставить слово «мяукает»')
  })

  it('повторный тап по выбранному слову и Escape снимают выбор', async () => {
    const wrapper = await mountPlay()

    await poolChip(wrapper, 'мяукает').trigger('click')
    await poolChip(wrapper, 'мяукает').trigger('click')
    expect(poolChip(wrapper, 'мяукает').attributes('aria-pressed')).toBe('false')
    expect(live(wrapper)).toBe('Выбор снят.')

    await poolChip(wrapper, 'лает').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(poolChip(wrapper, 'лает').attributes('aria-pressed')).toBe('false')
  })

  it('тап по слову, затем по пропуску ставит слово; фокус — на следующий пустой пропуск', async () => {
    const wrapper = await mountPlay()

    await poolChip(wrapper, 'мяукает').trigger('click')
    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')
    await flushPromises()

    expect(slot(wrapper, 0).get('.word-chip').text()).toBe('мяукает')
    expect(wrapper.findAll('.fill-blanks-board__pool .word-chip').map((chip) => chip.text())).toEqual(['лает'])
    expect(live(wrapper)).toBe('Слово «мяукает» вставлено в пропуск 1. Осталось 1.')
    expect(document.activeElement).toBe(slot(wrapper, 1).get('.blank-slot__drop').element)
    expect(wrapper.get('.fill-blanks-board__progress').text()).toBe('1 / 2')
  })

  it('тап по пустому пропуску без выбранного слова ничего не ставит', async () => {
    const wrapper = await mountPlay()

    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')

    expect(useFillBlanksPlayStore().placements).toEqual([null, null])
  })

  it('последнее слово: «Проверить» становится активной и получает фокус', async () => {
    const wrapper = await mountPlay()

    await poolChip(wrapper, 'мяукает').trigger('click')
    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')
    await poolChip(wrapper, 'лает').trigger('click')
    await slot(wrapper, 1).get('.blank-slot__drop').trigger('click')
    await flushPromises()

    const check = wrapper.get('.fill-blanks-board__check')
    expect(check.text()).toBe('Проверить')
    expect(check.attributes('disabled')).toBeUndefined()
    expect(document.activeElement).toBe(check.element)
    expect(live(wrapper)).toBe('Все пропуски заполнены. Можно проверять.')
  })

  it('слово в пропуске выбрано → кнопка возврата в лотке возвращает его в банк', async () => {
    const wrapper = await mountPlay()
    await poolChip(wrapper, 'мяукает').trigger('click')
    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')
    await slot(wrapper, 0).get('.word-chip').trigger('click')

    const remove = wrapper.get('.fill-blanks-board__return')
    expect(remove.text()).toBe('Вернуть слово «мяукает» в банк слов')
    await remove.trigger('click')
    await flushPromises()

    expect(slot(wrapper, 0).find('.word-chip').exists()).toBe(false)
    expect(wrapper.findAll('.fill-blanks-board__pool .word-chip')).toHaveLength(2)
    expect(live(wrapper)).toBe('Слово «мяукает» возвращено в банк слов.')
  })

  it('Delete на слове в пропуске возвращает его в банк', async () => {
    const wrapper = await mountPlay()
    await poolChip(wrapper, 'мяукает').trigger('click')
    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')

    await slot(wrapper, 0).get('.word-chip').trigger('keydown', { key: 'Delete' })
    await flushPromises()

    expect(slot(wrapper, 0).find('.word-chip').exists()).toBe(false)
    expect(wrapper.findAll('.fill-blanks-board__pool .word-chip')).toHaveLength(2)
    expect(live(wrapper)).toBe('Слово «мяукает» возвращено в банк слов.')
  })

  it('выбранное слово тапом по поставленному — замена, старое возвращается в банк', async () => {
    const wrapper = await mountPlay()
    await poolChip(wrapper, 'мяукает').trigger('click')
    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')

    await poolChip(wrapper, 'лает').trigger('click')
    const placed = slot(wrapper, 0).get('.word-chip')
    expect(placed.attributes('aria-label')).toBe('Пропуск 1: заменить «мяукает» на «лает»')
    await placed.trigger('click')
    await flushPromises()

    expect(useFillBlanksPlayStore().placements).toEqual([0, null])
    expect(wrapper.findAll('.fill-blanks-board__pool .word-chip').map((chip) => chip.text())).toEqual(['мяукает'])
    expect(live(wrapper)).toBe('Слово «лает» вставлено в пропуск 1, «мяукает» вернулось в банк слов.')
  })

  it('поставленное слово можно выбрать и перенести в другой пропуск', async () => {
    const wrapper = await mountPlay()
    await poolChip(wrapper, 'мяукает').trigger('click')
    await slot(wrapper, 0).get('.blank-slot__drop').trigger('click')

    await slot(wrapper, 0).get('.word-chip').trigger('click')
    expect(slot(wrapper, 0).get('.word-chip').attributes('aria-pressed')).toBe('true')
    await slot(wrapper, 1).get('.blank-slot__drop').trigger('click')

    expect(useFillBlanksPlayStore().placements).toEqual([null, 1])
  })
})

describe('FillBlanksPlay: перетаскивание', () => {
  function rect(top: number, bottom: number, left = 0, right = 360) {
    return { top, bottom, left, right, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }
  }

  function pointer(type: string, x: number, y: number) {
    return new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', bubbles: true })
  }

  async function layout(wrapper: Wrapper) {
    vi.spyOn(wrapper.get('.fill-blanks-board__tray').element, 'getBoundingClientRect').mockReturnValue(rect(56, 186) as DOMRect)
    vi.spyOn(slot(wrapper, 0).element, 'getBoundingClientRect').mockReturnValue(rect(220, 264, 40, 140) as DOMRect)
    vi.spyOn(slot(wrapper, 1).element, 'getBoundingClientRect').mockReturnValue(rect(220, 264, 200, 300) as DOMRect)
  }

  async function dragTo(from: Element, x: number, y: number) {
    from.dispatchEvent(pointer('pointerdown', 100, 120))
    window.dispatchEvent(pointer('pointermove', 100, 140))
    window.dispatchEvent(pointer('pointermove', x, y))
    await flushPromises()
    window.dispatchEvent(pointer('pointerup', x, y))
    await flushPromises()
  }

  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
  })

  it('перетаскивание и тап дают одинаковое состояние', async () => {
    const byDrag = await mountPlay()
    await layout(byDrag)
    await dragTo(poolChip(byDrag, 'мяукает').element, 80, 240)
    const dragged = [...useFillBlanksPlayStore().placements]
    byDrag.unmount()
    mounted.splice(0)

    const byTap = await mountPlay()
    await poolChip(byTap, 'мяукает').trigger('click')
    await slot(byTap, 0).get('.blank-slot__drop').trigger('click')

    expect(dragged).toEqual([1, null])
    expect(useFillBlanksPlayStore().placements).toEqual(dragged)
  })

  it('слово в руке подсвечивает цели и рисует копию, место в лотке — пунктир; pointercancel отменяет', async () => {
    const wrapper = await mountPlay()
    await layout(wrapper)

    poolChip(wrapper, 'мяукает').element.dispatchEvent(pointer('pointerdown', 100, 120))
    window.dispatchEvent(pointer('pointermove', 80, 240))
    await flushPromises()

    expect(wrapper.find('.word-chip--lifted').exists()).toBe(true)
    expect(poolChip(wrapper, 'мяукает').classes()).toContain('word-chip--ghost')
    expect(slot(wrapper, 0).classes()).toContain('blank-slot--over')
    expect(slot(wrapper, 1).classes()).toContain('blank-slot--armed')
    expect(live(wrapper)).toBe('Взято слово «мяукает».')

    window.dispatchEvent(pointer('pointercancel', 80, 240))
    await flushPromises()
    expect(wrapper.find('.word-chip--lifted').exists()).toBe(false)
    expect(useFillBlanksPlayStore().placements).toEqual([null, null])
  })

  it('перетаскивание из заполненного пропуска оставляет ghost-чип (без скачка ширины)', async () => {
    const wrapper = await mountPlay()
    await layout(wrapper)
    await dragTo(poolChip(wrapper, 'мяукает').element, 80, 240)

    slot(wrapper, 0).get('.word-chip').element.dispatchEvent(pointer('pointerdown', 80, 240))
    window.dispatchEvent(pointer('pointermove', 240, 240))
    await flushPromises()

    expect(slot(wrapper, 0).get('.word-chip').classes()).toContain('word-chip--ghost')
    expect(slot(wrapper, 1).classes()).toContain('blank-slot--over')

    window.dispatchEvent(pointer('pointerup', 240, 240))
    await flushPromises()
    expect(useFillBlanksPlayStore().placements).toEqual([null, 1])
  })

  it('сдвиг меньше порога — это тап, а не перетаскивание', async () => {
    const wrapper = await mountPlay()
    await layout(wrapper)

    poolChip(wrapper, 'мяукает').element.dispatchEvent(pointer('pointerdown', 100, 120))
    window.dispatchEvent(pointer('pointermove', 103, 124))
    window.dispatchEvent(pointer('pointerup', 103, 124))
    await poolChip(wrapper, 'мяукает').trigger('click')

    expect(wrapper.find('.word-chip--lifted').exists()).toBe(false)
    expect(useFillBlanksPlayStore().picked).toBe(1)
  })

  it('отпустить мимо — слово остаётся на месте; click после перетаскивания не выбирает слово', async () => {
    const wrapper = await mountPlay()
    await layout(wrapper)

    const chip = poolChip(wrapper, 'мяукает').element
    chip.dispatchEvent(pointer('pointerdown', 100, 120))
    window.dispatchEvent(pointer('pointermove', 100, 700))
    await flushPromises()
    window.dispatchEvent(pointer('pointerup', 100, 700))
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()

    expect(useFillBlanksPlayStore().placements).toEqual([null, null])
    expect(useFillBlanksPlayStore().picked).toBeNull()
  })

  it('на занятый пропуск — оверлей «Заменить?» и замена; в лоток — возврат', async () => {
    const wrapper = await mountPlay()
    await layout(wrapper)
    await dragTo(poolChip(wrapper, 'мяукает').element, 80, 240)

    poolChip(wrapper, 'лает').element.dispatchEvent(pointer('pointerdown', 100, 120))
    window.dispatchEvent(pointer('pointermove', 80, 240))
    await flushPromises()
    expect(slot(wrapper, 0).get('.blank-slot__replace').text()).toBe('Заменить?')
    window.dispatchEvent(pointer('pointerup', 80, 240))
    await flushPromises()

    expect(useFillBlanksPlayStore().placements).toEqual([0, null])
    expect(useFillBlanksPlayStore().pool).toEqual([1])

    await dragTo(slot(wrapper, 0).get('.word-chip').element, 100, 100)
    expect(useFillBlanksPlayStore().placements).toEqual([null, null])
    expect(live(wrapper)).toBe('Слово «лает» возвращено в банк слов.')
  })

  it('Escape во время перетаскивания возвращает слово на место', async () => {
    const wrapper = await mountPlay()
    await layout(wrapper)
    poolChip(wrapper, 'мяукает').element.dispatchEvent(pointer('pointerdown', 100, 120))
    window.dispatchEvent(pointer('pointermove', 80, 240))
    await flushPromises()
    expect(wrapper.find('.word-chip--lifted').exists()).toBe(true)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()

    expect(wrapper.find('.word-chip--lifted').exists()).toBe(false)
    expect(useFillBlanksPlayStore().placements).toEqual([null, null])
    expect(useFillBlanksPlayStore().pool).toEqual([0, 1])
  })
})

describe('FillBlanksPlay: итог и разбор', () => {
  async function playToResult(
    response = initial(),
    finishResponse: Awaited<ReturnType<typeof fillBlanksPlayApi.finish>> = { result: RESULT },
  ) {
    finish.mockResolvedValue(finishResponse)
    const wrapper = await mountPlay(response)
    const store = useFillBlanksPlayStore()
    store.placeWord(1, 0)
    store.placeWord(0, 1)
    await wrapper.vm.$nextTick()
    await wrapper.get('.fill-blanks-board__check').trigger('click')
    await flushPromises()
    return wrapper
  }

  it('процент, оценка, «Верно X из Y»; фокус на заголовке итога', async () => {
    const wrapper = await playToResult(initial({ showAnswers: false }))

    expect(wrapper.get('.fill-blanks-result__title').text()).toBe('Вы прошли задание «Животные»')
    expect(wrapper.get('.fill-blanks-result__percent').text()).toBe('50%')
    expect(wrapper.get('.fill-blanks-result__grade').text()).toBe('Оценка: 3')
    expect(wrapper.get('.fill-blanks-result__stat').text()).toBe('Верно: 1 из 2')
    expect(document.activeElement).toBe(wrapper.get('.fill-blanks-result__title').element)
  })

  it('без showAnswers — нет разбора и нет «Правильно:», есть пояснение', async () => {
    const wrapper = await playToResult(initial({ showAnswers: false }))

    expect(wrapper.find('.review-blank').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Правильно:')
    expect(wrapper.get('.fill-blanks-result__hidden').text()).toBe('В этом задании правильные слова не показываются.')
  })

  it('с review — связный текст с инлайн-разбором; вердикт берётся из review сервера', async () => {
    const review = { blanks: ['мяукает', 'лает'], results: [true, false] }
    const wrapper = await playToResult(initial({ showAnswers: true }), { result: RESULT, review })

    const blanks = wrapper.findAll('.review-blank')
    expect(blanks).toHaveLength(2)
    expect(blanks[0]!.classes()).toContain('review-blank--correct')
    expect(blanks[0]!.text()).toContain('мяукает')
    expect(blanks[0]!.find('.review-blank__right').exists()).toBe(false)
    expect(blanks[1]!.classes()).toContain('review-blank--wrong')
    expect(blanks[1]!.text()).toContain('Неверно')
    expect(blanks[1]!.get('.review-blank__right').text()).toBe('Правильно: лает')
  })

  it('время вышло: пустые пропуски уходят как null и отмечаются «Нет ответа»', async () => {
    finish.mockResolvedValue({
      result: { ...RESULT, percent: 0, correctCount: 0 },
      review: { blanks: ['мяукает', 'лает'], results: [false, false] },
    })
    const wrapper = await mountPlay()

    await useFillBlanksPlayStore().expire()
    await flushPromises()

    expect(finish).toHaveBeenCalledWith(SOURCE, { version: 'v1', answers: [null, null] })
    expect(wrapper.get('.fill-blanks-result__note').text()).toBe('Время вышло: пустые пропуски засчитаны как неверные')
    const blanks = wrapper.findAll('.review-blank')
    expect(blanks[0]!.classes()).toContain('review-blank--empty')
    expect(blanks[0]!.text()).toContain('Пропуск не заполнен')
    expect(blanks[0]!.text()).toContain('Нет ответа')
    expect(blanks[0]!.get('.review-blank__right').text()).toBe('Правильно: мяукает')
  })

  it('«Пройти ещё раз» — новый GET и снова доска', async () => {
    const wrapper = await playToResult()
    get.mockResolvedValue(initial())

    await wrapper.get('.fill-blanks-result__again').trigger('click')
    await flushPromises()

    expect(get).toHaveBeenCalledWith(SOURCE)
    expect(wrapper.find('.fill-blanks-board').exists()).toBe(true)
  })
})

describe('FillBlanksPlay: ошибки', () => {
  async function failCheck(error: unknown) {
    finish.mockRejectedValue(error)
    const wrapper = await mountPlay()
    const store = useFillBlanksPlayStore()
    store.placeWord(1, 0)
    store.placeWord(0, 1)
    await store.check()
    await flushPromises()
    return wrapper
  }

  it('404 — «не найдено»', async () => {
    const wrapper = await failCheck(new ApiError(404))
    expect(wrapper.get('[role="alert"]').text()).toBe('Задание не найдено или удалено')
  })

  it('409 — «задание изменено» и кнопка перезапуска', async () => {
    const wrapper = await failCheck(new ApiError(409))
    expect(wrapper.find('.fill-blanks-play__button').exists()).toBe(true)
  })

  it('сетевая ошибка — «повторить» повторяет проверку', async () => {
    const wrapper = await failCheck(new Error('network'))
    finish.mockResolvedValue({ result: RESULT })

    await wrapper.get('.fill-blanks-play__button').trigger('click')
    await flushPromises()

    expect(finish).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.fill-blanks-result').exists()).toBe(true)
  })
})
