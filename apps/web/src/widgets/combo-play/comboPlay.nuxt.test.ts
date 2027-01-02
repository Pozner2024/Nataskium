import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comboPlayApi, type PlayComboResponse } from '@/entities/combo'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import ComboPlay from './ComboPlay.vue'
import {
  COMBO_ADVANCE_MS,
  COMBO_FEEDBACK_CORRECT_MS,
  COMBO_FEEDBACK_WRONG_MS,
  useComboPlayStore,
} from './store'

vi.mock('@/entities/quiz', () => ({
  playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() },
}))

vi.mock('@/entities/combo', () => ({
  comboPlayApi: { check: vi.fn(), finish: vi.fn() },
}))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const mounted: { unmount: () => void }[] = []

function makeCombo(overrides: Partial<PlayComboResponse> = {}): PlayComboResponse {
  return {
    type: 'combo',
    title: 'Большое комбо',
    showAnswers: true,
    shuffleQuestions: false,
    version: 'v1',
    timer: { mode: 'stopwatch' },
    introTheme: 'nataskium-night',
    blocks: [
      {
        kind: 'quiz',
        text: 'Выберите гласные',
        imageUrl: null,
        options: [
          { text: 'А', imageUrl: null },
          { text: 'Б', imageUrl: null },
          { text: 'О', imageUrl: null },
        ],
        selectCount: 2,
      },
      { kind: 'truefalse', statement: 'Земля круглая' },
      { kind: 'shortanswer', text: 'Столица Франции', imageUrl: null },
      { kind: 'anagram', letters: ['К', 'Т', 'О'], hint: 'Животное', targetLetters: ['К', 'О', 'Т'] },
    ],
    ...overrides,
  }
}

const FINISH_RESPONSE = {
  result: {
    correctCount: 3,
    partialCount: 0,
    totalCount: 4,
    percent: 75,
    grade: '8',
  },
  review: [
    { kind: 'quiz' as const, correct: true, partial: false, correctOptions: [0, 2] },
    { kind: 'truefalse' as const, correct: false, rightAnswer: true },
    { kind: 'shortanswer' as const, correct: true, correctAnswer: 'Париж' },
    { kind: 'anagram' as const, correct: true, rightWord: 'КОТ' },
  ],
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  useComboPlayStore().dispose()
  vi.useRealTimers()
})

describe('useComboPlayStore', () => {
  it('обрабатывает 404, 409, неверный тип и повтор после сетевой ошибки', async () => {
    const store = useComboPlayStore()

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(404))
    await store.start(SOURCE)
    expect(store.status).toBe('notFound')

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(409))
    await store.start(SOURCE)
    expect(store.status).toBe('changed')

    vi.mocked(playApi.get).mockResolvedValueOnce({
      type: 'groupsort',
      title: 'Другой тип',
      showAnswers: false,
      version: 'v1',
      timer: { mode: 'none' },
      introTheme: 'nataskium-night',
      groups: ['А', 'Б'],
      items: ['1', '2'],
    })
    await store.start(SOURCE)
    expect(store.status).toBe('notFound')

    vi.mocked(playApi.get).mockRejectedValueOnce(new Error('network'))
    await store.start(SOURCE)
    expect(store.status).toBe('failed')

    vi.mocked(playApi.get).mockResolvedValueOnce(makeCombo())
    await store.retry()
    expect(store.status).toBe('ready')
    expect(store.blocks).toHaveLength(4)
  })

  it('проходит все 4 типа блоков с showAnswers: true, соблюдая паузы фидбека, и открывает итог', async () => {
    const store = useComboPlayStore()
    await store.start(SOURCE, makeCombo({ showAnswers: true }))

    vi.mocked(comboPlayApi.check)
      .mockResolvedValueOnce({ kind: 'quiz', correct: [0, 2] })
      .mockResolvedValueOnce({ kind: 'truefalse', correct: false })
      .mockResolvedValueOnce({ kind: 'shortanswer', correct: true, correctAnswer: 'Париж' })
      .mockResolvedValueOnce({ kind: 'anagram', correct: true, rightWord: 'КОТ' })
    vi.mocked(comboPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    // 1. quiz — верный ответ: автопереход через COMBO_FEEDBACK_CORRECT_MS
    await store.submit({ kind: 'quiz', selected: [0, 2] })
    expect(store.checkState).toEqual({ kind: 'quiz', correct: [0, 2] })
    expect(store.advancing).toBe(true)
    vi.advanceTimersByTime(COMBO_FEEDBACK_CORRECT_MS - 1)
    expect(store.current).toBe(0)
    vi.advanceTimersByTime(1)
    expect(store.current).toBe(1)

    // 2. truefalse — неверный ответ: автопереход через COMBO_FEEDBACK_WRONG_MS
    await store.submit({ kind: 'truefalse', answer: false })
    expect(store.checkState).toEqual({ kind: 'truefalse', correct: false })
    vi.advanceTimersByTime(COMBO_FEEDBACK_CORRECT_MS)
    expect(store.current).toBe(1)
    vi.advanceTimersByTime(COMBO_FEEDBACK_WRONG_MS - COMBO_FEEDBACK_CORRECT_MS)
    expect(store.current).toBe(2)

    // Навигация к предыдущему блоку блокирует ответ, возврат вперёд разблокирует
    store.prev()
    expect(store.viewing).toBe(1)
    expect(store.canAnswer).toBe(false)
    expect(store.canForward).toBe(true)
    store.forward()
    expect(store.viewing).toBe(2)
    expect(store.canAnswer).toBe(true)

    // 3. shortanswer
    await store.submit({ kind: 'shortanswer', answer: 'Париж' })
    vi.advanceTimersByTime(COMBO_FEEDBACK_CORRECT_MS)
    expect(store.current).toBe(3)

    // 4. anagram (последний блок) -> finish
    await store.submit({ kind: 'anagram', word: 'КОТ' })
    await vi.advanceTimersByTimeAsync(COMBO_FEEDBACK_CORRECT_MS)
    await flushPromises()

    expect(comboPlayApi.check).toHaveBeenCalledTimes(4)
    expect(comboPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [
        { kind: 'quiz', selected: [0, 2] },
        { kind: 'truefalse', answer: false },
        { kind: 'shortanswer', answer: 'Париж' },
        { kind: 'anagram', word: 'КОТ' },
      ],
    })
    expect(store.phase).toBe('result')
    expect(store.result).toEqual(FINISH_RESPONSE.result)
    expect(store.review).toHaveLength(4)
  })

  it('при showAnswers: false не вызывает check и переходит через COMBO_ADVANCE_MS', async () => {
    const store = useComboPlayStore()
    await store.start(SOURCE, makeCombo({ showAnswers: false }))
    vi.mocked(comboPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })

    await store.submit({ kind: 'quiz', selected: [0, 2] })
    expect(comboPlayApi.check).not.toHaveBeenCalled()
    vi.advanceTimersByTime(COMBO_ADVANCE_MS)
    expect(store.current).toBe(1)

    await store.submit({ kind: 'truefalse', answer: true })
    vi.advanceTimersByTime(COMBO_ADVANCE_MS)
    await store.submit({ kind: 'shortanswer', answer: 'Париж' })
    vi.advanceTimersByTime(COMBO_ADVANCE_MS)
    await store.submit({ kind: 'anagram', word: 'КОТ' })
    await vi.advanceTimersByTimeAsync(COMBO_ADVANCE_MS)
    await flushPromises()

    expect(comboPlayApi.check).not.toHaveBeenCalled()
    expect(store.phase).toBe('result')
    expect(store.review).toBeNull()
  })

  it('pauseClock удерживает таймер и отложенный переход, а expire завершает игру по таймауту', async () => {
    const store = useComboPlayStore()
    await store.start(SOURCE, makeCombo({ showAnswers: false, timer: { mode: 'limit', seconds: 30 } }))
    vi.mocked(comboPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })

    vi.advanceTimersByTime(5000)
    await store.submit({ kind: 'quiz', selected: [0, 2] })
    store.pauseClock()
    expect(store.elapsedSeconds).toBe(5)

    vi.advanceTimersByTime(10_000)
    expect(store.current).toBe(0)

    store.resumeClock()
    vi.advanceTimersByTime(COMBO_ADVANCE_MS)
    expect(store.current).toBe(1)

    await store.expire()
    expect(store.timedOut).toBe(true)
    expect(store.phase).toBe('result')
    expect(comboPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [{ kind: 'quiz', selected: [0, 2] }, null, null, null],
    })
  })
})

describe('ComboPlay (компонентный проход всех 4 блоков)', () => {
  it('проходит викторину, правда/ложь, краткий ответ и анаграмму и позволяет начать заново', async () => {
    const hiddenCombo = makeCombo({
      showAnswers: false,
      blocks: makeCombo().blocks.map((block) =>
        block.kind === 'anagram' ? { kind: 'anagram', letters: block.letters, hint: block.hint } : block,
      ),
    })
    vi.mocked(comboPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })
    vi.mocked(playApi.get).mockResolvedValueOnce(hiddenCombo)

    const wrapper = await mountSuspended(ComboPlay, {
      props: { source: SOURCE, initial: hiddenCombo },
    })
    mounted.push(wrapper)
    await flushPromises()

    // 1. quiz (selectCount: 2)
    const options = wrapper.findAll('.combo-block-view__option')
    expect(options).toHaveLength(3)
    await options[0]!.trigger('click')
    expect(wrapper.find('.combo-play__progress').text()).toBe('1 / 4')
    await options[2]!.trigger('click')
    await vi.advanceTimersByTimeAsync(COMBO_ADVANCE_MS)
    await flushPromises()
    expect(wrapper.find('.combo-play__progress').text()).toBe('2 / 4')

    // 2. truefalse
    await wrapper.find('.combo-block-view__tf-button--yes').trigger('click')
    await vi.advanceTimersByTimeAsync(COMBO_ADVANCE_MS)
    await flushPromises()
    expect(wrapper.find('.combo-play__progress').text()).toBe('3 / 4')

    // 3. shortanswer
    await wrapper.find('.combo-block-view__input').setValue('Париж')
    await wrapper.find('.combo-block-view__sa-form').trigger('submit')
    await vi.advanceTimersByTimeAsync(COMBO_ADVANCE_MS)
    await flushPromises()
    expect(wrapper.find('.combo-play__progress').text()).toBe('4 / 4')

    // 4. anagram: тап по буквам в банке -> слоты заполняются -> отправка
    const bankTiles = wrapper.findAll<HTMLButtonElement>('.combo-block-view__anagram-bank .combo-block-view__tile')
    expect(bankTiles).toHaveLength(3)
    const focused = vi.spyOn(HTMLElement.prototype, 'focus')
    await bankTiles[0]!.trigger('click')
    await flushPromises()
    expect(focused.mock.contexts.at(-1)).toBe(bankTiles[1]!.element)
    await bankTiles[2]!.trigger('click')
    await bankTiles[1]!.trigger('click')
    await flushPromises()
    expect(focused.mock.contexts.at(-1)).toBe(wrapper.find('.combo-block-view__submit').element)
    focused.mockRestore()
    await wrapper.find('.combo-block-view__submit').trigger('click')
    await vi.advanceTimersByTimeAsync(COMBO_ADVANCE_MS)
    await flushPromises()

    expect(comboPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [
        { kind: 'quiz', selected: [0, 2] },
        { kind: 'truefalse', answer: true },
        { kind: 'shortanswer', answer: 'Париж' },
        { kind: 'anagram', word: 'КОТ' },
      ],
    })
    expect(wrapper.find('.combo-result__percent').text()).toContain('75')
    expect(wrapper.find('.combo-result__hidden').exists()).toBe(true)

    await wrapper.find('.combo-result__again').trigger('click')
    await flushPromises()
    expect(wrapper.find('.combo-play__progress').text()).toBe('1 / 4')
  })

  function imageQuiz(showAnswers: boolean): PlayComboResponse {
    return makeCombo({
      showAnswers,
      blocks: [
        {
          kind: 'quiz',
          text: 'Где кошка?',
          imageUrl: null,
          options: [
            { text: '', imageUrl: 'https://img.test/1.webp' },
            { text: '', imageUrl: 'https://img.test/2.webp' },
            { text: '', imageUrl: 'https://img.test/3.webp' },
          ],
          selectCount: 1,
        },
        { kind: 'truefalse', statement: 'Земля круглая' },
        { kind: 'shortanswer', text: 'Столица Франции', imageUrl: null },
      ],
    })
  }

  async function mountCombo(initial: PlayComboResponse) {
    const wrapper = await mountSuspended(ComboPlay, { props: { source: SOURCE, initial } })
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('называет варианты-картинки, отмечает выбор и показывает вердикт значком и объявлением', async () => {
    vi.mocked(comboPlayApi.check)
      .mockResolvedValueOnce({ kind: 'quiz', correct: [1] })
      .mockResolvedValueOnce({ kind: 'truefalse', correct: true })
      .mockResolvedValueOnce({ kind: 'shortanswer', correct: false, correctAnswer: 'Париж' })
    const wrapper = await mountCombo(imageQuiz(true))
    const live = wrapper.find('[aria-live="polite"].combo-play__sr-only')
    const options = wrapper.findAll('.combo-block-view__option')

    expect(live.text()).toBe('')
    expect(options.map((option) => option.attributes('aria-label'))).toEqual(['Картинка 1', 'Картинка 2', 'Картинка 3'])
    expect(options.map((option) => option.attributes('aria-pressed'))).toEqual(['false', 'false', 'false'])

    await options[0]!.trigger('click')
    await flushPromises()

    expect(options[0]!.attributes('aria-pressed')).toBe('true')
    expect(options.map((option) => option.attributes('aria-label'))).toEqual([
      'Картинка 1, неверно',
      'Картинка 2, правильный вариант, не отмечен',
      'Картинка 3',
    ])
    expect(options.map((option) => option.find('.combo-block-view__mark').exists())).toEqual([true, true, false])
    expect(live.text()).toBe('Неверно')

    await vi.advanceTimersByTimeAsync(COMBO_FEEDBACK_WRONG_MS)
    await flushPromises()
    expect(live.text()).toBe('')

    await wrapper.find('.combo-block-view__tf-button--yes').trigger('click')
    await flushPromises()
    expect(wrapper.find('.combo-block-view__tf-button--yes').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.combo-block-view__tf-button--yes .combo-block-view__mark').text()).toBe('✓')
    expect(wrapper.find('.combo-block-view__tf-button--no .combo-block-view__mark').exists()).toBe(false)
    expect(live.text()).toBe('Верно')

    await vi.advanceTimersByTimeAsync(COMBO_FEEDBACK_CORRECT_MS)
    await flushPromises()
    const input = wrapper.find('.combo-block-view__input')
    expect(input.attributes('aria-label')).toBeTruthy()
    await input.setValue('Лион')
    await wrapper.find('.combo-block-view__sa-form').trigger('submit')
    await flushPromises()
    expect(live.text()).toContain('Неверно')
    expect(live.text()).toContain('Париж')
  })

  it('при скрытых ответах не раскрывает верность ни значком, ни объявлением', async () => {
    const wrapper = await mountCombo(imageQuiz(false))
    const options = wrapper.findAll('.combo-block-view__option')

    await options[0]!.trigger('click')
    await flushPromises()

    expect(options[0]!.attributes('aria-pressed')).toBe('true')
    expect(options[0]!.attributes('aria-label')).toBe('Картинка 1')
    expect(wrapper.find('.combo-block-view__mark').exists()).toBe(false)
    expect(wrapper.find('[aria-live="polite"].combo-play__sr-only').text()).toBe('')
  })

  it('проходит блоки missingletters (choices) и rankorder с проверкой и разбором в результате', async () => {
    const extendedCombo = makeCombo({
      showAnswers: true,
      blocks: [
        {
          kind: 'missingletters',
          answerMode: 'choices',
          segments: ['м', 'локо'],
          hint: 'Напиток',
          imageUrl: null,
          choices: [['о', 'а']],
        },
        {
          kind: 'rankorder',
          prompt: 'Планеты от Солнца',
          startLabel: 'Ближе',
          endLabel: 'Дальше',
          items: [
            { text: 'Венера', imageUrl: null },
            { text: 'Меркурий', imageUrl: null },
            { text: 'Земля', imageUrl: null },
          ],
        },
      ],
    })

    vi.mocked(comboPlayApi.check)
      .mockResolvedValueOnce({ kind: 'missingletters', results: [true], correctAnswers: ['о'] })
      .mockResolvedValueOnce({
        kind: 'rankorder',
        correctPositions: [true, true, true],
        correctOrder: ['Меркурий', 'Венера', 'Земля'],
      })
    vi.mocked(comboPlayApi.finish).mockResolvedValueOnce({
      result: { percent: 100, grade: '5', correctCount: 4, partialCount: 0, totalCount: 4 },
      review: [
        { kind: 'missingletters', correct: true, results: [true], correctAnswers: ['о'] },
        { kind: 'rankorder', correct: true, correctPositions: [true, true, true], correctOrder: ['Меркурий', 'Венера', 'Земля'] },
      ],
    })

    const wrapper = await mountSuspended(ComboPlay, {
      props: { source: SOURCE, initial: extendedCombo },
    })
    mounted.push(wrapper)
    await flushPromises()

    // 1. missingletters (choices): выбираем «о» и отправляем
    const choiceButtons = wrapper.findAll('.combo-ml-play__choice')
    expect(choiceButtons).toHaveLength(2)
    await choiceButtons[0]!.trigger('click')
    await wrapper.find('.combo-ml-play__submit').trigger('click')
    await flushPromises()

    expect(comboPlayApi.check).toHaveBeenNthCalledWith(1, SOURCE, {
      version: 'v1',
      blockIndex: 0,
      answer: { kind: 'missingletters', answers: ['о'] },
    })

    await vi.advanceTimersByTimeAsync(COMBO_FEEDBACK_CORRECT_MS)
    await flushPromises()

    // 2. rankorder: поднимаем «Меркурий» на 1-е место и отправляем
    const cards = wrapper.findAll('.combo-ro-play__card')
    expect(cards).toHaveLength(3)
    await cards[1]!.findAll('.combo-ro-play__arrow')[0]!.trigger('click')
    await wrapper.find('.combo-ro-play__submit').trigger('click')
    await flushPromises()

    expect(comboPlayApi.check).toHaveBeenNthCalledWith(2, SOURCE, {
      version: 'v1',
      blockIndex: 1,
      answer: { kind: 'rankorder', order: ['Меркурий', 'Венера', 'Земля'] },
    })

    await vi.advanceTimersByTimeAsync(COMBO_FEEDBACK_CORRECT_MS)
    await flushPromises()

    expect(comboPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [
        { kind: 'missingletters', answers: ['о'] },
        { kind: 'rankorder', order: ['Меркурий', 'Венера', 'Земля'] },
      ],
    })
    expect(wrapper.find('.combo-result__percent').text()).toContain('100')
    expect(wrapper.findAll('.combo-result__row')).toHaveLength(2)
  })
  it('номер задания назван словами, на первом задании фокус переходит со стрелки «назад» на «вперёд»', async () => {
    vi.mocked(comboPlayApi.check).mockResolvedValueOnce({ kind: 'truefalse', correct: true })
    const blocks: PlayComboResponse['blocks'] = [
      { kind: 'truefalse', statement: 'Земля круглая' },
      { kind: 'truefalse', statement: 'Луна квадратная' },
    ]
    const wrapper = await mountSuspended(ComboPlay, { props: { source: SOURCE, initial: makeCombo({ blocks }) }, attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()
    await wrapper.get('.combo-block-view__tf-button').trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(COMBO_FEEDBACK_CORRECT_MS)
    await flushPromises()
    expect(wrapper.get('.combo-play__counter').text()).toContain('Вопрос 2 из 2')

    const [prev, next] = wrapper.findAll<HTMLButtonElement>('.combo-play__arrow')
    prev!.element.focus()
    await prev!.trigger('click')
    await flushPromises()
    expect(wrapper.get('.combo-play__counter').text()).toContain('Вопрос 1 из 2')
    expect(document.activeElement).toBe(next!.element)
  })

  it('пропущенные буквы: у вариантов есть подпись и отметка выбора', async () => {
    const blocks: PlayComboResponse['blocks'] = [
      { kind: 'missingletters', answerMode: 'choices', segments: ['м', 'локо'], hint: '', imageUrl: null, choices: [['о', 'а']] },
    ]
    const wrapper = await mountSuspended(ComboPlay, { props: { source: SOURCE, initial: makeCombo({ blocks }) } })
    mounted.push(wrapper)
    await flushPromises()
    const group = wrapper.get('.combo-ml-play__choices')
    expect(group.attributes()).toMatchObject({ role: 'group', 'aria-label': 'Варианты для пропуска 1' })
    await group.findAll('button')[0]!.trigger('click')
    expect(group.findAll('button').map((button) => button.attributes('aria-pressed'))).toEqual(['true', 'false'])
  })

  it('анаграмма: после проверки собранное слово окрашено по итогу, подсветка мест убрана', async () => {
    vi.mocked(comboPlayApi.check).mockResolvedValueOnce({ kind: 'anagram', correct: false, rightWord: 'КОТ' })
    const blocks: PlayComboResponse['blocks'] = [{ kind: 'anagram', letters: ['К', 'Т', 'О'], hint: 'Животное', targetLetters: ['К', 'О', 'Т'] }]
    const wrapper = await mountSuspended(ComboPlay, { props: { source: SOURCE, initial: makeCombo({ blocks }) } })
    mounted.push(wrapper)
    await flushPromises()
    for (const letter of wrapper.findAll('.combo-block-view__anagram-bank button')) await letter.trigger('click')
    const slots = () => wrapper.findAll('.combo-block-view__anagram-slots button')
    expect(slots()[0]!.classes()).toContain('combo-block-view__tile--in-place')

    await wrapper.get('.combo-block-view__submit').trigger('click')
    await flushPromises()
    for (const slot of slots()) {
      expect(slot.classes()).toContain('combo-block-view__tile--wrong')
      expect(slot.classes()).not.toContain('combo-block-view__tile--in-place')
    }
  })
})
