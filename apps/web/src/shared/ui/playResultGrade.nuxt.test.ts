import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { QuizResult } from '@nataskium/shared/grading'
import { describe, expect, it } from 'vitest'
import PlayResultGrade from './PlayResultGrade.vue'

describe('строка оценки на странице задания', () => {
  it.each([
    ['ru', 'Оценка', 'Зачёт', 'Незачёт'],
    ['en', 'Grade', 'Pass', 'Fail'],
    ['de', 'Note', 'Bestanden', 'Nicht bestanden'],
    ['fr', 'Note', 'Réussi', 'Non réussi'],
  ] as const)('показывает оценки на %s', async (locale, title, pass, fail) => {
    const result: QuizResult = { percent: 100, correctCount: 1, partialCount: 0, totalCount: 1, grade: '5' }
    const wrapper = await mountSuspended(PlayResultGrade, {
      props: { result },
      route: locale === 'ru' ? '/' : `/${locale}`,
    })
    try {
      expect(wrapper.text()).toMatch(new RegExp(`^${title}\\s*:\\s*5$`))
      await wrapper.setProps({ result: { ...result, grade: 'A' } })
      expect(wrapper.text()).toMatch(new RegExp(`^${title}\\s*:\\s*A$`))
      await wrapper.setProps({ result: { ...result, grade: 'pass' } })
      expect(wrapper.text()).toMatch(new RegExp(`^${title}\\s*:\\s*pass$`))
      await wrapper.setProps({ result: { ...result, grade: 'pass', gradeTranslation: 'pass' } })
      expect(wrapper.text()).toContain(pass)
      await wrapper.setProps({ result: { ...result, grade: 'fail', gradeTranslation: 'fail' } })
      expect(wrapper.text()).toContain(fail)
    } finally {
      wrapper.unmount()
    }
  })
})
