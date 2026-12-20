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
  rankOrderPlayApi: { check: vi.fn() },
}))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const WIN_DELAY_MS = 650
const mounted: { unmount: () => void }[] = []

function makeRankOrder(overrides: Partial<PlayRankOrderResponse> = {}): PlayRankOrderResponse {
  return {
    type: 'rankorder',
    title: 'Планеты',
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
})
