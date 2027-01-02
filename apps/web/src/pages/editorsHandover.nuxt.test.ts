import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { matchingApi } from '@/entities/matching'
import { quizApi } from '@/entities/quiz'
import { trueFalseApi } from '@/entities/true-false'
import { useAuthStore } from '@/features/auth'
import { AppConfirmDialog } from '@/shared'
import { useMatchingEditorStore } from '@/widgets/matching-editor'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import { useTrueFalseEditorStore } from '@/widgets/true-false-editor'
import MatchingEditorPage from './MatchingEditorPage.vue'
import QuizEditorPage from './QuizEditorPage.vue'
import TrueFalseEditorPage from './TrueFalseEditorPage.vue'

type Guard = (to: { path: string }) => boolean | Promise<boolean>

const { navigateToMock, guards } = vi.hoisted(() => ({ navigateToMock: vi.fn(), guards: [] as unknown[] }))
mockNuxtImport('navigateTo', () => navigateToMock)
mockNuxtImport('onBeforeRouteLeave', () => (guard: unknown) => guards.push(guard))

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SAVED = { id: ID, shareToken: 'abcdefghijklmnopqrstuv', joinCode: '1234', updatedAt: '2027-01-02T10:00:00.000Z' }

let wrapper: VueWrapper | undefined
let respond: () => void

beforeEach(() => {
  vi.restoreAllMocks()
  navigateToMock.mockReset()
  guards.length = 0
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false },
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

const EDITORS = [
  ['quiz', QuizEditorPage, () => {
    vi.spyOn(quizApi, 'create').mockImplementation((input) => new Promise((resolve) => {
      const questions = input.questions.map((question) => ({
        ...question,
        imageUrl: null,
        options: question.options.map((option) => ({ ...option, imageUrl: null })),
      }))
      respond = () => resolve({ quiz: { ...input, ...SAVED, questions } })
    }))
    const { quiz } = useQuizEditorStore()
    Object.assign(quiz, { title: 'Столицы', group: 'other' })
    quiz.questions[0]!.text = 'Столица Франции?'
    quiz.questions[0]!.options.forEach((option, index) => (option.text = `Город ${index}`))
    return () => (quiz.title = 'Дописано')
  }],
  ['matching', MatchingEditorPage, () => {
    vi.spyOn(matchingApi, 'create').mockImplementation((input) => new Promise((resolve) => {
      respond = () => resolve({ matching: { ...input, ...SAVED } })
    }))
    const { matching } = useMatchingEditorStore()
    const pairs = [{ term: 'Митоз', definition: 'Деление клетки' }, { term: 'Ядро', definition: 'Хранит ДНК' }]
    Object.assign(matching, { title: 'Клетка', group: 'other', pairs })
    return () => (matching.title = 'Дописано')
  }],
  ['true-false', TrueFalseEditorPage, () => {
    vi.spyOn(trueFalseApi, 'create').mockImplementation((input) => new Promise((resolve) => {
      respond = () => resolve({ trueFalse: { ...input, ...SAVED } })
    }))
    const { trueFalse } = useTrueFalseEditorStore()
    const items = [{ statement: 'Митоз — деление', answer: true }, { statement: 'Ядро есть у бактерий', answer: false }]
    Object.assign(trueFalse, { title: 'Клетка', group: 'other', items })
    return () => (trueFalse.title = 'Дописано')
  }],
] as const

// Переход проверяется, пока navigateTo не завершился: только тогда действует передача задания
async function saveWhileTyping([, Page, fill]: (typeof EDITORS)[number], targetPath?: string) {
  wrapper = await mountSuspended(Page)
  const typeMore = fill()
  const answers: (boolean | Promise<boolean>)[] = []
  navigateToMock.mockImplementation(async (path: string) => {
    answers.push((guards[0] as Guard)({ path: targetPath ?? path }))
  })
  await flushPromises()
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  typeMore()
  respond()
  await flushPromises()
  return answers
}

function isLeaveAsked(): boolean {
  // У викторины есть и другие диалоги подтверждения
  return wrapper!.findAllComponents(AppConfirmDialog).some((dialog) => dialog.props('open'))
}

describe.each(EDITORS)('%s: правки во время первого сохранения', (...editor) => {
  it('переход к созданному заданию не спрашивает об уходе', async () => {
    expect(await saveWhileTyping(editor)).toEqual([true])
    expect(isLeaveAsked()).toBe(false)
  })

  it('уход на другую страницу по-прежнему спрашивает', async () => {
    await saveWhileTyping(editor, '/teacher/activities')
    expect(isLeaveAsked()).toBe(true)
  })
})

it('quiz: пока картинка загружается, переход к созданному заданию спрашивает — иначе она пропала бы молча', async () => {
  const [name, Page, fill] = EDITORS[0]
  const startUpload = () => {
    const typeMore = fill()
    return () => {
      wrapper!.getComponent({ name: 'QuestionCard' }).vm.$emit('uploading', Symbol('image'), true)
      return typeMore()
    }
  }

  await saveWhileTyping([name, Page, startUpload])

  expect(isLeaveAsked()).toBe(true)
})
