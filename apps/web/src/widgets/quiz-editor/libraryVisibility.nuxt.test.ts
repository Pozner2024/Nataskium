import { quizInputSchema } from '@nataskium/shared/schemas'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { libraryApi } from '@/entities/library'
import { quizApi } from '@/entities/quiz'
import { useAuthStore } from '@/features/auth'
import QuizEditorPage from '@/pages/QuizEditorPage.vue'
import { useQuizEditorStore } from './store'

afterEach(() => {
  useQuizEditorStore().reset()
  vi.restoreAllMocks()
})

it('скрытое задание открывается с галочкой и сохраняет явное снятие галочки', async () => {
  const id = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
  const updatedAt = '2026-12-19T10:00:00.000Z'
  const input = quizInputSchema.parse({
    title: 'Столицы', showAnswers: true, gradingScale: null,
    questions: [{ text: 'Столица Франции?', options: [{ text: 'Париж', isCorrect: true }, { text: 'Рим', isCorrect: false }] }],
  })
  const quiz = {
    ...input, id, updatedAt, shareToken: 'abcdefghijklmnopqrstuv', joinCode: '1234',
    questions: input.questions.map(q => ({ ...q, imageUrl: null, options: q.options.map(o => ({ ...o, imageUrl: null })) })),
  }
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
  vi.spyOn(libraryApi, 'groups').mockResolvedValue({ groups: [] })
  vi.spyOn(quizApi, 'get').mockResolvedValue({ quiz: { ...quiz, hiddenFromLibrary: true } })
  const update = vi.spyOn(quizApi, 'update').mockResolvedValue({ quiz })
  const page = await mountSuspended(QuizEditorPage, { props: { quizId: id } })
  try {
    await flushPromises()
    const field = page.get<HTMLInputElement>('.library-visibility input')
    const store = useQuizEditorStore()
    expect(field.element.checked).toBe(true)
    expect(store.isDirty).toBe(false)
    await field.setValue(false)
    expect(store.isDirty).toBe(true)
    await page.get('.quiz-editor__form').trigger('submit')
    await flushPromises()
    expect(update).toHaveBeenCalledWith(id, expect.objectContaining({ hiddenFromLibrary: false }), 'access-1', updatedAt)
    expect(store.isDirty).toBe(false)
    store.reset()
    store.quiz.hiddenFromLibrary = true
    expect(store.isDirty).toBe(true)
    store.quiz.hiddenFromLibrary = false
    expect(store.isDirty).toBe(false)
  } finally {
    page.unmount()
  }
})
