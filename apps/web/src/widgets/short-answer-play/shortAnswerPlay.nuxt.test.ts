import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playApi } from '@/entities/quiz'
import { shortAnswerPlayApi, type PlayShortAnswerResponse } from '@/entities/short-answer'
import { ApiError } from '@/shared'
import ShortAnswerPlay from './ShortAnswerPlay.vue'
import {
  ANSWER_ADVANCE_MS,
  ANSWER_FEEDBACK_CORRECT_MS,
  ANSWER_FEEDBACK_WRONG_MS,
  useShortAnswerPlayStore,
} from './store'

vi.mock('@/entities/quiz', () => ({
  playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() },
}))

vi.mock('@/entities/short-answer', () => ({
  shortAnswerPlayApi: { check: vi.fn(), finish: vi.fn() },
}))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const mounted: { unmount: () => void }[] = []

function makeShortAnswer(overrides: Partial<PlayShortAnswerResponse> = {}): PlayShortAnswerResponse {
  return {
    type: 'shortanswer',
    title: 'Столицы',
    showAnswers: true,
    shuffleQuestions: false,
    version: 'v1',
    timer: { mode: 'stopwatch' },
    introTheme: 'nataskium-night',
    questions: [
      { text: 'Столица Франции', imageUrl: null },
      { text: 'Столица Италии', imageUrl: null },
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
    { correct: true, correctAnswer: 'Париж' },
    { correct: false, correctAnswer: 'Рим' },
  ],
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  useShortAnswerPlayStore().dispose()
  vi.useRealTimers()
})

describe('useShortAnswerPlayStore', () => {
  it('обрабатывает 404, 409, неверный тип и retry после сетевой ошибки', async () => {
    const store = useShortAnswerPlayStore()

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

    vi.mocked(playApi.get).mockResolvedValueOnce(makeShortAnswer())
    await store.retry()
    expect(store.status).toBe('ready')
    expect(store.questions).toHaveLength(2)
  })

  it('обрезает пробелы, игнорирует пустой ввод, проверяет ответы с разными паузами и завершает игру', async () => {
    const store = useShortAnswerPlayStore()
    await store.start(SOURCE, makeShortAnswer({ showAnswers: true }))

    vi.mocked(shortAnswerPlayApi.check)
      .mockResolvedValueOnce({ correct: true, correctAnswer: 'Париж' })
      .mockResolvedValueOnce({ correct: false, correctAnswer: 'Рим' })
    vi.mocked(shortAnswerPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    // Пустой ввод не отправляется
    await store.submit('   ')
    expect(shortAnswerPlayApi.check).not.toHaveBeenCalled()
    expect(store.answers).toEqual([null, null])

    // Верный ответ — переход через ANSWER_FEEDBACK_CORRECT_MS
    await store.submit('  Париж  ')
    expect(shortAnswerPlayApi.check).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      questionIndex: 0,
      answer: 'Париж',
    })
    vi.advanceTimersByTime(ANSWER_FEEDBACK_CORRECT_MS - 1)
    expect(store.current).toBe(0)
    vi.advanceTimersByTime(1)
    expect(store.current).toBe(1)

    // Просмотр предыдущего вопроса блокирует ввод
    store.prev()
    expect(store.viewing).toBe(0)
    expect(store.canAnswer).toBe(false)
    store.forward()
    expect(store.viewing).toBe(1)
    expect(store.canAnswer).toBe(true)

    // Неверный ответ — переход через ANSWER_FEEDBACK_WRONG_MS
    await store.submit('Милан')
    vi.advanceTimersByTime(ANSWER_FEEDBACK_CORRECT_MS)
    expect(store.phase).toBe('question')
    await vi.advanceTimersByTimeAsync(ANSWER_FEEDBACK_WRONG_MS - ANSWER_FEEDBACK_CORRECT_MS)
    await flushPromises()

    expect(shortAnswerPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: ['Париж', 'Милан'],
    })
    expect(store.phase).toBe('result')
    expect(store.result).toEqual(FINISH_RESPONSE.result)
    expect(store.review).toHaveLength(2)
  })

  it('при showAnswers: false не вызывает check, а pauseClock и expire корректно управляют таймером', async () => {
    const store = useShortAnswerPlayStore()
    await store.start(SOURCE, makeShortAnswer({ showAnswers: false, timer: { mode: 'limit', seconds: 30 } }))
    vi.mocked(shortAnswerPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })

    vi.advanceTimersByTime(4000)
    await store.submit('Париж')
    expect(shortAnswerPlayApi.check).not.toHaveBeenCalled()

    store.pauseClock()
    expect(store.elapsedSeconds).toBe(4)
    vi.advanceTimersByTime(10_000)
    expect(store.current).toBe(0)

    store.resumeClock()
    vi.advanceTimersByTime(ANSWER_ADVANCE_MS)
    expect(store.current).toBe(1)

    await store.expire()
    expect(store.timedOut).toBe(true)
    expect(store.phase).toBe('result')
    expect(shortAnswerPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: ['Париж', null],
    })
  })
})

describe('ShortAnswerPlay (компонентный проход)', () => {
  it('принимает ввод в поле, показывает вердикт с правильным ответом и экран результата с разбором', async () => {
    vi.mocked(shortAnswerPlayApi.check)
      .mockResolvedValueOnce({ correct: true, correctAnswer: 'Париж' })
      .mockResolvedValueOnce({ correct: false, correctAnswer: 'Рим' })
    vi.mocked(shortAnswerPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    const wrapper = await mountSuspended(ShortAnswerPlay, {
      props: { source: SOURCE, initial: makeShortAnswer({ showAnswers: true }) },
    })
    mounted.push(wrapper)
    await flushPromises()

    const submitBtn = () => wrapper.find('.short-answer-question__submit')
    expect(submitBtn().attributes('disabled')).toBeDefined()

    await wrapper.find('.short-answer-question__input').setValue('  Париж ')
    expect(submitBtn().attributes('disabled')).toBeUndefined()
    await wrapper.find('.short-answer-question__form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.short-answer-question__feedback--correct').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(ANSWER_FEEDBACK_CORRECT_MS)
    await flushPromises()
    expect(wrapper.find('.short-answer-play__progress').text()).toBe('2 / 2')

    await wrapper.find('.short-answer-question__input').setValue('Милан')
    await wrapper.find('.short-answer-question__form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.short-answer-question__feedback--wrong').exists()).toBe(true)
    expect(wrapper.find('.short-answer-question__right').text()).toContain('Рим')

    await vi.advanceTimersByTimeAsync(ANSWER_FEEDBACK_WRONG_MS)
    await flushPromises()

    expect(shortAnswerPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: ['Париж', 'Милан'],
    })
    expect(wrapper.find('.short-answer-result__percent').text()).toContain('50')
    expect(wrapper.findAll('.short-answer-result__row')).toHaveLength(2)
  })
})
