import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiActivityForm, type AiFormGeneratedPayload } from '@/features/ai-activity-form'
import { useAuthStore } from '@/features/auth'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import TeacherAiPage from './TeacherAiPage.vue'

const { navigate, state } = vi.hoisted(() => ({
  navigate: vi.fn(),
  state: { failQuizEditorChunk: false },
}))

mockNuxtImport('navigateTo', () => navigate)

vi.mock('@/widgets/quiz-editor', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/widgets/quiz-editor')>()
  return {
    get useQuizEditorStore() {
      if (state.failQuizEditorChunk) throw new TypeError('Failed to fetch dynamically imported module')
      return actual.useQuizEditorStore
    },
  }
})

const PAYLOAD: AiFormGeneratedPayload = {
  result: {
    kind: 'quiz',
    title: 'Столицы',
    questions: [{
      text: 'Столица Франции?',
      imageId: null,
      options: [{ text: 'Париж', isCorrect: true, imageId: null }, { text: 'Рим', isCorrect: false, imageId: null }],
    }],
  },
  settings: {
    hiddenFromLibrary: true,
    showAnswers: true,
    gradingScale: 'ten',
    timer: { mode: 'none' },
    introTheme: 'nataskium-night',
  },
}

let wrapper: VueWrapper | undefined

beforeEach(() => {
  vi.resetAllMocks()
  state.failQuizEditorChunk = false
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  state.failQuizEditorChunk = false
  useQuizEditorStore().reset()
  vi.restoreAllMocks()
})

describe('TeacherAiPage: ленивая загрузка редактора', () => {
  it('при сбое загрузки чанка редактора сохраняет черновик и открывает его по кнопке повтора', async () => {
    state.failQuizEditorChunk = true
    wrapper = await mountSuspended(TeacherAiPage)

    wrapper.findComponent(AiActivityForm).vm.$emit('generated', PAYLOAD)
    await vi.waitFor(() => expect(wrapper?.find('.teacher-ai-page__error').exists()).toBe(true))

    expect(navigate).not.toHaveBeenCalled()

    state.failQuizEditorChunk = false
    await wrapper.get('.teacher-ai-page__retry').trigger('click')
    await flushPromises()

    expect(wrapper.find('.teacher-ai-page__error').exists()).toBe(false)
    expect(useQuizEditorStore().quiz.title).toBe('Столицы')
    expect(useQuizEditorStore().quiz.hiddenFromLibrary).toBe(true)
    expect(navigate).toHaveBeenCalledWith('/teacher/quiz/new')
  })

  it('при сбое navigateTo сохраняет черновик, кнопка повтора успешно открывает редактор', async () => {
    navigate.mockRejectedValueOnce(new TypeError('Failed to fetch route chunk')).mockResolvedValueOnce(undefined)
    wrapper = await mountSuspended(TeacherAiPage)

    wrapper.findComponent(AiActivityForm).vm.$emit('generated', PAYLOAD)
    await vi.waitFor(() => expect(wrapper?.find('.teacher-ai-page__error').exists()).toBe(true))
    expect(navigate).toHaveBeenCalledTimes(1)

    await wrapper.get('.teacher-ai-page__retry').trigger('click')
    await flushPromises()

    expect(wrapper.find('.teacher-ai-page__error').exists()).toBe(false)
    expect(navigate).toHaveBeenCalledTimes(2)
    expect(navigate).toHaveBeenLastCalledWith('/teacher/quiz/new')
  })

  it('игнорирует повторную попытку открытия редактора, пока переход уже выполняется', async () => {
    let resolveNav!: () => void
    const pendingNav = new Promise<void>((resolve) => { resolveNav = resolve })

    state.failQuizEditorChunk = true
    wrapper = await mountSuspended(TeacherAiPage)

    wrapper.findComponent(AiActivityForm).vm.$emit('generated', PAYLOAD)
    await vi.waitFor(() => expect(wrapper?.find('.teacher-ai-page__retry').exists()).toBe(true))

    state.failQuizEditorChunk = false
    navigate.mockReturnValueOnce(pendingNav)

    await wrapper.get('.teacher-ai-page__retry').trigger('click')
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))

    wrapper.findComponent(AiActivityForm).vm.$emit('generated', PAYLOAD)
    await flushPromises()
    expect(navigate).toHaveBeenCalledTimes(1)

    resolveNav()
    await flushPromises()
    expect(wrapper.find('.teacher-ai-page__error').exists()).toBe(false)
  })

  it('unmount во время перехода не показывает ошибку и не падает', async () => {
    let rejectNav!: (err: Error) => void
    const failingNav = new Promise<void>((_resolve, reject) => { rejectNav = reject })
    navigate.mockReturnValueOnce(failingNav)

    wrapper = await mountSuspended(TeacherAiPage)
    wrapper.findComponent(AiActivityForm).vm.$emit('generated', PAYLOAD)
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))

    wrapper.unmount()
    rejectNav(new TypeError('Aborted'))
    await flushPromises()

    expect(navigate).toHaveBeenCalledTimes(1)
  })
})
