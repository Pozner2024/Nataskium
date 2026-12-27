import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { quizApi, type ActivityStatsResponse } from '@/entities/quiz'
import { useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import ActivityStats from './ActivityStats.vue'

const TEACHER = { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false }
const ACTIVITY_ID = '00000000-0000-4000-8000-000000000010'

const FILLED_STATS: ActivityStatsResponse = {
  activityId: ACTIVITY_ID,
  type: 'quiz',
  title: 'Неправильные глаголы',
  supported: true,
  completions: 10,
  averagePercent: 72,
  items: [
    { index: 0, label: 'Вопрос 1 (лёгкий)', sublabel: null, attempts: 10, correct: 10, wrong: 0, errorRate: 0 },
    { index: 1, label: 'Вопрос 2 (сложный)', sublabel: 'Подсказка', attempts: 10, correct: 2, wrong: 8, errorRate: 80 },
    { index: 2, label: 'Вопрос 3 (средний)', sublabel: null, attempts: 10, correct: 6, wrong: 4, errorRate: 40 },
  ],
}

const WAITING_STATS: ActivityStatsResponse = {
  ...FILLED_STATS,
  completions: 0,
  averagePercent: null,
  items: [],
}

const FIRST_BATCH_STATS: ActivityStatsResponse = {
  ...FILLED_STATS,
  completions: 5,
  averagePercent: 60,
  items: [
    { index: 0, label: 'Вопрос 1 (лёгкий)', sublabel: null, attempts: 5, correct: 5, wrong: 0, errorRate: 0 },
    { index: 1, label: 'Вопрос 2 (сложный)', sublabel: 'Подсказка', attempts: 5, correct: 1, wrong: 4, errorRate: 80 },
    { index: 2, label: 'Вопрос 3 (средний)', sublabel: null, attempts: 5, correct: 3, wrong: 2, errorRate: 40 },
  ],
}

beforeEach(() => {
  vi.restoreAllMocks()
  useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
})

async function mountStats(route = '/') {
  const wrapper = await mountSuspended(ActivityStats, { props: { activityId: ACTIVITY_ID }, route })
  await flushPromises()
  return wrapper
}

describe('ActivityStats', () => {
  it('показывает сводку, самый сложный вопрос и сортирует по ошибкам по умолчанию', async () => {
    const getStats = vi.spyOn(quizApi, 'getStats').mockResolvedValue(FILLED_STATS)
    const wrapper = await mountStats()

    expect(getStats).toHaveBeenCalledWith(ACTIVITY_ID, 'access-1')
    expect(wrapper.text()).toContain('Неправильные глаголы')
    expect(wrapper.text()).toContain('10')
    expect(wrapper.text()).toContain('72%')
    expect(wrapper.text()).toContain('80%')

    const labelsHardest = wrapper.findAll('.stat-row__label').map((el) => el.text())
    expect(labelsHardest).toEqual(['Вопрос 2 (сложный)', 'Вопрос 3 (средний)', 'Вопрос 1 (лёгкий)'])

    // Переключение сортировки на «По порядку»
    const sortButtons = wrapper.findAll('.activity-stats__sort-btn')
    await sortButtons[1]!.trigger('click')
    const labelsOrder = wrapper.findAll('.stat-row__label').map((el) => el.text())
    expect(labelsOrder).toEqual(['Вопрос 1 (лёгкий)', 'Вопрос 2 (сложный)', 'Вопрос 3 (средний)'])
  })

  it('сбрасывает статистику после подтверждения в диалоге', async () => {
    vi.spyOn(quizApi, 'getStats').mockResolvedValue(FILLED_STATS)
    const resetStats = vi.spyOn(quizApi, 'resetStats').mockResolvedValue(undefined)
    const wrapper = await mountStats()

    await wrapper.find('.activity-stats__action-btn--reset').trigger('click')
    await flushPromises()
    expect(resetStats).not.toHaveBeenCalled()

    await wrapper.find('.app-confirm-dialog__confirm').trigger('click')
    await flushPromises()

    expect(resetStats).toHaveBeenCalledWith(ACTIVITY_ID, 'access-1')
    expect(wrapper.text()).toContain('Отчёт ещё не готов')
    expect(wrapper.find('.stats-summary').exists()).toBe(false)
    expect(wrapper.get<HTMLButtonElement>('.activity-stats__action-btn--reset').element.disabled).toBe(false)
  })

  it('позволяет сбросить ожидание до первого отчёта, не меняя видимое состояние', async () => {
    vi.spyOn(quizApi, 'getStats').mockResolvedValue(WAITING_STATS)
    const resetStats = vi.spyOn(quizApi, 'resetStats').mockResolvedValue(undefined)
    const wrapper = await mountStats()
    const beforeReset = wrapper.get('.app-empty-state').text()

    await wrapper.get('.activity-stats__action-btn--reset').trigger('click')
    expect(resetStats).not.toHaveBeenCalled()
    await wrapper.get('.app-confirm-dialog__confirm').trigger('click')
    await flushPromises()

    expect(resetStats).toHaveBeenCalledExactlyOnceWith(ACTIVITY_ID, 'access-1')
    expect(wrapper.get('.app-empty-state').text()).toBe(beforeReset)
    expect(wrapper.find('.stats-summary').exists()).toBe(false)
    expect(wrapper.find('.activity-stats__questions').exists()).toBe(false)
    expect(wrapper.get<HTMLButtonElement>('.activity-stats__action-btn--reset').element.disabled).toBe(false)
  })

  it.each([
    ['/', 'Отчёт ещё не готов', 'после 5 завершённых прохождений'],
    ['/en', 'Report not ready yet', 'after 5 completed attempts'],
    ['/de', 'Der Bericht ist noch nicht verfügbar', 'nach 5 abgeschlossenen Durchläufen'],
    ['/fr', 'Le rapport n’est pas encore disponible', 'après 5 participations terminées'],
  ] as const)('объясняет ожидание первого отчёта, не показывая число попыток (%s)', async (route, title, cadence) => {
    vi.spyOn(quizApi, 'getStats').mockResolvedValue(WAITING_STATS)
    const wrapper = await mountStats(route)

    try {
      expect(wrapper.get('.app-empty-state__title').text()).toBe(title)
      expect(wrapper.get('.app-empty-state__text').text()).toContain(cadence)
      expect(wrapper.find('.stats-summary').exists()).toBe(false)
      expect(wrapper.find('.activity-stats__questions').exists()).toBe(false)
      expect(wrapper.get<HTMLButtonElement>('.activity-stats__action-btn--reset').element.disabled).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('показывает первый блок и не меняет опубликованную сводку до следующего блока', async () => {
    vi.spyOn(quizApi, 'getStats')
      .mockResolvedValueOnce(WAITING_STATS)
      .mockResolvedValueOnce(FIRST_BATCH_STATS)
      .mockResolvedValueOnce({ ...FIRST_BATCH_STATS })
      .mockResolvedValueOnce(FILLED_STATS)
    const wrapper = await mountStats()
    const refresh = async () => {
      await wrapper.get('.activity-stats__action-btn--refresh').trigger('click')
      await flushPromises()
    }
    const report = () => ({
      summary: wrapper.get('.stats-summary').text(),
      questions: wrapper.get('.activity-stats__questions').text(),
    })

    expect(wrapper.find('.stats-summary').exists()).toBe(false)
    await refresh()
    const firstReport = report()
    expect(wrapper.findAll('.stats-summary__value').map((el) => el.text())).toEqual(['5', '60%'])
    expect(firstReport.summary).toContain('Учтено прохождений')
    expect(firstReport.questions).toContain('Верно: 1 из 5')
    expect(wrapper.text()).toContain('полные группы по 5 завершённых прохождений')

    await refresh()
    expect(report()).toEqual(firstReport)

    await refresh()
    expect(wrapper.findAll('.stats-summary__value').map((el) => el.text())).toEqual(['10', '72%'])
    expect(report().questions).toContain('Верно: 2 из 10')
  })

  it('показывает сообщение для неподдерживаемого типа задания', async () => {
    vi.spyOn(quizApi, 'getStats').mockResolvedValue({
      activityId: ACTIVITY_ID,
      type: 'flippairs',
      title: 'Открой пары',
      supported: false,
      completions: 0,
      averagePercent: null,
      items: [],
    })
    const wrapper = await mountStats()

    expect(wrapper.text()).toContain('Для этого формата отчёт не ведётся')
    expect(wrapper.find('.activity-stats__actions').exists()).toBe(false)
  })

  it('показывает «Задание не найдено» при 404', async () => {
    vi.spyOn(quizApi, 'getStats').mockRejectedValueOnce(new ApiError(404))
    const notFoundWrapper = await mountStats()
    expect(notFoundWrapper.text()).toContain('Задание не найдено')
  })

  it('показывает ошибку и кнопку «Повторить» при сбое загрузки', async () => {
    const retrySpy = vi.spyOn(quizApi, 'getStats').mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(FILLED_STATS)
    const errorWrapper = await mountStats()
    expect(errorWrapper.find('[role="alert"]').exists()).toBe(true)

    await errorWrapper.find('.activity-stats__retry').trigger('click')
    await flushPromises()
    expect(retrySpy).toHaveBeenCalledTimes(2)
    expect(errorWrapper.text()).toContain('Неправильные глаголы')
  })
})
