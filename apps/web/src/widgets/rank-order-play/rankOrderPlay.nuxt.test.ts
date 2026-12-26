import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playApi } from '@/entities/quiz'
import { rankOrderPlayApi, type PlayRankOrderResponse } from '@/entities/rank-order'
import { ApiError } from '@/shared'
import RankOrderPlay from './RankOrderPlay.vue'
import { useRankOrderPlayStore } from './store'

vi.mock('@/entities/quiz', () => ({
  playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() },
}))

vi.mock('@/entities/rank-order', () => ({
  rankOrderPlayApi: { check: vi.fn(), finish: vi.fn() },
}))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const WIN_DELAY_MS = 650
const mounted: { unmount: () => void }[] = []

function makeRankOrder(overrides: Partial<PlayRankOrderResponse> = {}): PlayRankOrderResponse {
  return {
    type: 'rankorder',
    title: 'Планеты',
    showAnswers: true,
    isGraded: false,
    version: 'v1',
    timer: { mode: 'stopwatch' },
    introTheme: 'nataskium-night',
    prompt: 'От ближайшей к Солнцу',
    startLabel: 'Ближе',
    endLabel: 'Дальше',
    items: [
      { text: 'Земля', imageUrl: null },
      { text: 'Меркурий', imageUrl: null },
      { text: 'Венера', imageUrl: null },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  useRankOrderPlayStore().dispose()
  vi.useRealTimers()
})

describe('useRankOrderPlayStore', () => {
  it('обрабатывает 404, неверный тип и сетевую ошибку при загрузке', async () => {
    const store = useRankOrderPlayStore()

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(404))
    await store.load(SOURCE)
    expect(store.status).toBe('notFound')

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
    await store.load(SOURCE)
    expect(store.status).toBe('notFound')

    vi.mocked(playApi.get).mockRejectedValueOnce(new Error('network'))
    await store.load(SOURCE)
    expect(store.status).toBe('failed')

    vi.mocked(playApi.get).mockResolvedValueOnce(makeRankOrder())
    await store.load(SOURCE)
    expect(store.status).toBe('ready')
    expect(store.items.map((item) => item.text)).toEqual(['Земля', 'Меркурий', 'Венера'])
  })

  it('переставляет карточки, сбрасывает прошлые пометки, обрабатывает ошибки check и побеждает через WIN_DELAY_MS', async () => {
    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder())

    vi.mocked(rankOrderPlayApi.check)
      .mockResolvedValueOnce({ correctPositions: [false, false, false], allCorrect: false })
      .mockRejectedValueOnce(new ApiError(409))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ correctPositions: [true, true, true], allCorrect: true })

    await store.check()
    expect(store.correctPositions).toEqual([false, false, false])
    expect(store.correctCount).toBe(0)
    expect(store.phase).toBe('playing')

    // Перестановка сбрасывает прошлые метки
    store.moveItem(1, 0) // Меркурий, Земля, Венера
    store.moveItem(2, 1) // Меркурий, Венера, Земля
    expect(store.items.map((item) => item.text)).toEqual(['Меркурий', 'Венера', 'Земля'])
    expect(store.correctPositions).toBeNull()

    // Ошибки 409 и сети при проверке
    await store.check()
    expect(store.checkError).toBe('changed')
    await store.check()
    expect(store.checkError).toBe('failed')

    vi.advanceTimersByTime(8000)
    await store.check()
    expect(rankOrderPlayApi.check).toHaveBeenLastCalledWith(SOURCE, {
      version: 'v1',
      order: ['Меркурий', 'Венера', 'Земля'],
    })
    expect(store.isCompleting).toBe(true)
    expect(store.phase).toBe('playing')

    // Таймаут во время завершающей паузы не перебивает победу
    store.expire()
    expect(store.timedOut).toBe(false)

    vi.advanceTimersByTime(WIN_DELAY_MS)
    expect(store.phase).toBe('result')
    expect(store.isCompleting).toBe(false)
    expect(store.elapsedSeconds).toBe(8)
  })

  it('pauseClock сохраняет время, а expire при limit фиксирует лимит и переводит в result', async () => {
    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ timer: { mode: 'limit', seconds: 45 } }))

    vi.advanceTimersByTime(5000)
    store.pauseClock()
    expect(store.elapsedSeconds).toBe(5)
    vi.advanceTimersByTime(10_000)
    store.resumeClock()
    expect(store.elapsedSeconds).toBeNull()

    store.expire()
    expect(store.timedOut).toBe(true)
    expect(store.elapsedSeconds).toBe(45)
    expect(store.phase).toBe('result')
  })
})

describe('RankOrderPlay (сортировка стрелками, проверка и итог)', () => {
  it('переставляет карточки кнопками ↑/↓, проверяет порядок и показывает экран результата', async () => {
    vi.mocked(rankOrderPlayApi.check)
      .mockResolvedValueOnce({ correctPositions: [false, true, false], allCorrect: false })
      .mockResolvedValueOnce({ correctPositions: [true, true, true], allCorrect: true })

    const wrapper = await mountSuspended(RankOrderPlay, {
      props: { source: SOURCE, initial: makeRankOrder() },
    })
    mounted.push(wrapper)
    await flushPromises()

    // Первая карточка: ↑ отключена; последняя: ↓ отключена
    const cards = () => wrapper.findAll('.rank-order-board__card')
    expect(cards()[0]!.findAll('.rank-order-board__arrow')[0]!.attributes('disabled')).toBeDefined()
    expect(cards()[2]!.findAll('.rank-order-board__arrow')[1]!.attributes('disabled')).toBeDefined()

    // Поднимаем «Меркурий» (индекс 1) наверх: [Меркурий, Земля, Венера]
    await cards()[1]!.findAll('.rank-order-board__arrow')[0]!.trigger('click')
    expect(cards().map((card) => card.find('.rank-order-board__text').text())).toEqual(['Меркурий', 'Земля', 'Венера'])

    // Частично верная проверка показывает метки позиций и сводку
    await wrapper.find('.rank-order-board__check').trigger('click')
    await flushPromises()
    expect(wrapper.find('.rank-order-board__summary').exists()).toBe(true)
    expect(wrapper.findAll('.rank-order-board__card--correct')).toHaveLength(1)
    expect(wrapper.findAll('.rank-order-board__card--wrong')).toHaveLength(2)

    // Опускаем «Землю» (индекс 1) вниз: [Меркурий, Венера, Земля]
    await cards()[1]!.findAll('.rank-order-board__arrow')[1]!.trigger('click')
    await wrapper.find('.rank-order-board__check').trigger('click')
    await flushPromises()

    expect(rankOrderPlayApi.check).toHaveBeenLastCalledWith(SOURCE, {
      version: 'v1',
      order: ['Меркурий', 'Венера', 'Земля'],
    })

    await vi.advanceTimersByTimeAsync(WIN_DELAY_MS)
    await flushPromises()

    expect(wrapper.find('.rank-order-result__title').exists()).toBe(true)
  })

  it('в режиме с оценкой отправляет ответ один раз через finish и показывает процент, оценку и разбор', async () => {
    vi.mocked(rankOrderPlayApi.finish).mockResolvedValueOnce({
      result: { percent: 67, grade: '4', correctCount: 2, partialCount: 0, totalCount: 3 },
      review: {
        correctPositions: [true, false, true],
        correctOrder: ['Меркурий', 'Венера', 'Земля'],
      },
    })

    const wrapper = await mountSuspended(RankOrderPlay, {
      props: { source: SOURCE, initial: makeRankOrder({ showAnswers: true, isGraded: true }) },
    })
    mounted.push(wrapper)
    await flushPromises()

    const submitButton = wrapper.find('.rank-order-board__check')
    expect(submitButton.text()).toBe('Проверить')
    await submitButton.trigger('click')
    await flushPromises()

    expect(rankOrderPlayApi.check).not.toHaveBeenCalled()
    expect(rankOrderPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      order: ['Земля', 'Меркурий', 'Венера'],
    })
    expect(wrapper.find('.rank-order-result__percent').text()).toContain('67')
    expect(wrapper.find('.rank-order-result__grade').text()).toContain('4')
    expect(wrapper.findAll('.rank-order-result__row')).toHaveLength(3)
    expect(wrapper.findAll('.rank-order-result__row--correct')).toHaveLength(2)
    expect(wrapper.findAll('.rank-order-result__row--wrong')).toHaveLength(1)
  })

  it('при showAnswers: false показывает кнопку «Завершить» и скрывает правильный порядок в результате', async () => {
    vi.mocked(rankOrderPlayApi.finish).mockResolvedValueOnce({
      result: { percent: 33, grade: null, correctCount: 1, partialCount: 0, totalCount: 3 },
    })

    const wrapper = await mountSuspended(RankOrderPlay, {
      props: { source: SOURCE, initial: makeRankOrder({ showAnswers: false, isGraded: false }) },
    })
    mounted.push(wrapper)
    await flushPromises()

    const submitButton = wrapper.find('.rank-order-board__check')
    expect(submitButton.text()).toBe('Завершить')
    await submitButton.trigger('click')
    await flushPromises()

    expect(rankOrderPlayApi.finish).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.rank-order-result__review').exists()).toBe(false)
    expect(wrapper.find('.rank-order-result__hidden').exists()).toBe(true)
  })

  it('expire в режиме одного ответа отправляет текущий порядок в finish', async () => {
    vi.mocked(rankOrderPlayApi.finish).mockResolvedValueOnce({
      result: { percent: 0, grade: '2', correctCount: 0, partialCount: 0, totalCount: 3 },
    })

    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ showAnswers: false, isGraded: true, timer: { mode: 'limit', seconds: 30 } }))

    store.expire()
    await flushPromises()

    expect(rankOrderPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      order: ['Земля', 'Меркурий', 'Венера'],
    })
    expect(store.timedOut).toBe(true)
    expect(store.phase).toBe('result')
    expect(store.result?.percent).toBe(0)
  })

  it('expire во время активного finish не отправляет второй запрос и не перебивает результат', async () => {
    let resolveFinish!: (value: { result: { percent: number; grade: string; correctCount: number; partialCount: number; totalCount: number } }) => void
    vi.mocked(rankOrderPlayApi.finish).mockImplementationOnce(
      () => new Promise((resolve) => { resolveFinish = resolve }),
    )

    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ showAnswers: true, isGraded: true, timer: { mode: 'limit', seconds: 30 } }))

    const pending = store.finish()
    store.expire()
    resolveFinish({ result: { percent: 100, grade: '5', correctCount: 3, partialCount: 0, totalCount: 3 } })
    await pending

    expect(rankOrderPlayApi.finish).toHaveBeenCalledTimes(1)
    expect(store.timedOut).toBe(false)
    expect(store.phase).toBe('result')
    expect(store.result?.percent).toBe(100)
  })

  it('ошибка сети при expire в режиме одного ответа оставляет экран с ошибкой, а не пустой result', async () => {
    vi.mocked(rankOrderPlayApi.finish).mockRejectedValueOnce(new Error('network'))

    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ showAnswers: false, isGraded: true, timer: { mode: 'limit', seconds: 30 } }))

    store.expire()
    await flushPromises()

    expect(store.phase).toBe('playing')
    expect(store.timedOut).toBe(false)
    expect(store.checkError).toBe('failed')
    expect(store.result).toBeNull()
    expect(store.startedAt).toBeNull()
    expect(store.elapsedSeconds).toBe(30)
  })

  it('после сбоя ручной отправки лимит времени продолжает действовать', async () => {
    vi.mocked(rankOrderPlayApi.finish).mockRejectedValue(new Error('network'))
    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ showAnswers: false, isGraded: true, timer: { mode: 'limit', seconds: 30 } }))
    const startedAt = store.startedAt
    vi.setSystemTime(Date.now() + 10_000)

    await store.finish()
    expect(store.checkError).toBe('failed')
    expect(store.startedAt).toBe(startedAt)
    expect(store.elapsedSeconds).toBeNull()

    store.expire()
    await flushPromises()
    const orderAtExpire = store.items.map((item) => item.text)
    store.moveItem(0, 1)
    await store.finish()
    expect(rankOrderPlayApi.finish).toHaveBeenLastCalledWith(SOURCE, { version: 'v1', order: orderAtExpire })
    expect(store.elapsedSeconds).toBe(30)
  })

  it('время прохождения не включает ожидание ответа сервера', async () => {
    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ isGraded: true }))
    vi.setSystemTime(Date.now() + 10_000)
    vi.mocked(rankOrderPlayApi.finish).mockImplementationOnce(async () => {
      vi.setSystemTime(Date.now() + 5_000)
      return { result: { percent: 100, correctCount: 3, partialCount: 0, totalCount: 3, grade: null } }
    })

    await store.finish()

    expect(store.phase).toBe('result')
    expect(store.elapsedSeconds).toBe(10)
  })

  it('restart сбрасывает часы до ответа загрузки, и expire во время загрузки не срабатывает', async () => {
    const reload = Promise.withResolvers<PlayRankOrderResponse>()
    vi.mocked(playApi.get).mockReturnValueOnce(reload.promise)

    const store = useRankOrderPlayStore()
    await store.load(SOURCE, makeRankOrder({ showAnswers: false, isGraded: true, timer: { mode: 'limit', seconds: 30 } }))
    expect(store.startedAt).not.toBeNull()

    const pending = store.restart()
    expect(store.status).toBe('loading')
    expect(store.startedAt).toBeNull()

    store.expire()
    await flushPromises()
    expect(rankOrderPlayApi.finish).not.toHaveBeenCalled()
    expect(store.phase).toBe('playing')

    reload.resolve(makeRankOrder({ version: 'v2', timer: { mode: 'limit', seconds: 30 } }))
    await pending
    expect(store.status).toBe('ready')
    expect(store.startedAt).not.toBeNull()
  })
})
