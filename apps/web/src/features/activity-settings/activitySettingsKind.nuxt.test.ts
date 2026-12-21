import type { ActivityKind } from '@nataskium/shared/schemas'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { libraryApi } from '@/entities/library'
import ActivitySettings from './ActivitySettings.vue'

const SETTINGS = { group: '', showAnswers: true, gradingScale: null, introTheme: 'nataskium-night' as const, timer: { mode: 'none' as const } }
const mounted: { unmount: () => void }[] = []

async function mountKind(kind?: ActivityKind) {
  const wrapper = await mountSuspended(ActivitySettings, {
    props: { settings: SETTINGS, disabled: false, save: async () => true, ...(kind ? { kind } : {}) },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.spyOn(libraryApi, 'groups').mockResolvedValue({ groups: [] } as never)
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.restoreAllMocks()
})

describe('ActivitySettings: подсказки по типу задания', () => {
  it('по умолчанию — подсказки викторины', async () => {
    const wrapper = await mountKind()

    expect(wrapper.get('#quiz-show-answers-hint').text()).toContain('после каждого ответа')
    expect(wrapper.get('#quiz-grading-hint').text()).toContain('правильных ответов')
  })

  it('сопоставление — одна проверка в конце и проценты правильных пар', async () => {
    const wrapper = await mountKind('matching')

    expect(wrapper.get('#quiz-show-answers-hint').text()).toBe(
      'Включено: после проверки учащийся видит, какие пары верные, и правильное слово к каждой неверной. Выключено: только процент и оценка.',
    )
    expect(wrapper.get('#quiz-grading-hint').text()).toBe('Оценка считается только по проценту правильных пар. Выберите шкалу.')
  })

  it('«да/нет» — подсказки про верные ответы, а не про пары', async () => {
    const wrapper = await mountKind('truefalse')

    expect(wrapper.get('#quiz-show-answers-hint').text()).toBe(
      'Включено: после проверки учащийся видит, какие ответы верные, и правильный ответ к каждому неверному. Выключено: только процент и оценка.',
    )
    expect(wrapper.get('#quiz-grading-hint').text()).toBe('Оценка считается только по проценту правильных ответов. Выберите шкалу.')
  })

  it('«заполнение пропусков» — подсказки про пропуски', async () => {
    const wrapper = await mountKind('fillblanks')

    expect(wrapper.get('#quiz-show-answers-hint').text()).toBe(
      'Включено: после проверки учащийся видит, какие пропуски заполнены верно, и правильное слово к каждому неверному. Выключено: только процент и оценка.',
    )
    expect(wrapper.get('#quiz-grading-hint').text()).toBe('Оценка считается только по проценту правильно заполненных пропусков. Выберите шкалу.')
  })

  it('«расставь по порядку» — показывает настройки ответов и оценки со своими подсказками', async () => {
    const wrapper = await mountKind('rankorder')

    expect(wrapper.get('#quiz-show-answers-hint').text()).toContain('правильный порядок карточек')
    expect(wrapper.get('#quiz-grading-hint').text()).toContain('проценту карточек, стоящих на своём месте')
  })
})
