import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/features/auth'
import TeacherAiPage from '@/pages/TeacherAiPage.vue'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import { aiApi } from './aiApi'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
mockNuxtImport('navigateTo', () => navigate)

afterEach(() => {
  useQuizEditorStore().reset()
  vi.restoreAllMocks()
})

it('переносит скрытие в черновик, не отправляя настройку генератору', async () => {
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
  const generate = vi.spyOn(aiApi, 'generate').mockResolvedValue({
    kind: 'quiz',
    title: 'Столицы',
    questions: [{
      text: 'Столица Франции?',
      imageId: null,
      options: [{ text: 'Париж', isCorrect: true, imageId: null }, { text: 'Рим', isCorrect: false, imageId: null }],
    }],
  })
  const page = await mountSuspended(TeacherAiPage)
  try {
    await page.get('.library-visibility input').setValue(true)
    await page.get('#ai-form-prompt').setValue('Столицы')
    await page.get('form.ai-activity-form').trigger('submit')
    await flushPromises()
    expect(generate).toHaveBeenCalledOnce()
    expect(generate.mock.calls[0]?.[0]).not.toHaveProperty('hiddenFromLibrary')
    expect(useQuizEditorStore().quiz.hiddenFromLibrary).toBe(true)
    expect(navigate).toHaveBeenCalledWith('/teacher/quiz/new')
  } finally {
    page.unmount()
  }
})
