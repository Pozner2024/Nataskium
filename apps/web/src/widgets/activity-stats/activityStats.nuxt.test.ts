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

beforeEach(() => {
  vi.restoreAllMocks()
  useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
})

async function mountStats() {
  const wrapper = await mountSuspended(ActivityStats, { props: { activityId: ACTIVITY_ID } })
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
    expect(wrapper.text()).toContain('Пока нет прохождений')
  })

  it('показывает пустое состояние, если прохождений ещё нет', async () => {
    vi.spyOn(quizApi, 'getStats').mockResolvedValue({
      ...FILLED_STATS,
      completions: 0,
      averagePercent: null,
      items: FILLED_STATS.items.map((item) => ({ ...item, attempts: 0, correct: 0, wrong: 0, errorRate: null })),
    })
    const wrapper = await mountStats()

    expect(wrapper.text()).toContain('Пока нет прохождений')
    expect(wrapper.find('.activity-stats__action-btn--reset').exists()).toBe(false)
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
