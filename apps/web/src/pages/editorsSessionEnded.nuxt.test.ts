import type { AuthSessionResponse } from '@nataskium/shared/schemas'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useNuxtApp, useRouter } from '#imports'
import { quizApi, type QuizInput } from '@/entities/quiz'
import { authApi, authorizedRequest, createSessionSync, useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import { useAnagramEditorStore } from '@/widgets/anagram-editor'
import { useComboEditorStore } from '@/widgets/combo-editor'
import { useCrosswordEditorStore } from '@/widgets/crossword-editor'
import { useFillBlanksEditorStore } from '@/widgets/fill-blanks-editor'
import { useFlipPairsEditorStore } from '@/widgets/flip-pairs-editor'
import { useGroupSortEditorStore } from '@/widgets/group-sort-editor'
import { useMatchingEditorStore } from '@/widgets/matching-editor'
import { useMissingLettersEditorStore } from '@/widgets/missing-letters-editor'
import { usePuzzleEditorStore } from '@/widgets/puzzle-editor'
import { useQuizEditorStore } from '@/widgets/quiz-editor'
import { useRankOrderEditorStore } from '@/widgets/rank-order-editor'
import { useShortAnswerEditorStore } from '@/widgets/short-answer-editor'
import { useTrueFalseEditorStore } from '@/widgets/true-false-editor'
import { useWordSearchEditorStore } from '@/widgets/word-search-editor'
import teacherAuth from '../../app/middleware/teacher-auth'
import TeacherLayout from '../../app/layouts/teacher.vue'
import AccountDeletedPage from './AccountDeletedPage.vue'
import AnagramEditorPage from './AnagramEditorPage.vue'
import ComboEditorPage from './ComboEditorPage.vue'
import CrosswordEditorPage from './CrosswordEditorPage.vue'
import FillBlanksEditorPage from './FillBlanksEditorPage.vue'
import FlipPairsEditorPage from './FlipPairsEditorPage.vue'
import GroupSortEditorPage from './GroupSortEditorPage.vue'
import MatchingEditorPage from './MatchingEditorPage.vue'
import MissingLettersEditorPage from './MissingLettersEditorPage.vue'
import PuzzleEditorPage from './PuzzleEditorPage.vue'
import QuizEditorPage from './QuizEditorPage.vue'
import RankOrderEditorPage from './RankOrderEditorPage.vue'
import ShortAnswerEditorPage from './ShortAnswerEditorPage.vue'
import TrueFalseEditorPage from './TrueFalseEditorPage.vue'
import WordSearchEditorPage from './WordSearchEditorPage.vue'

type Editor = [name: string, Page: new () => object, draft: () => { title: string }]

const EDITORS: Editor[] = [
  ['quiz', QuizEditorPage, () => useQuizEditorStore().quiz],
  ['matching', MatchingEditorPage, () => useMatchingEditorStore().matching],
  ['true-false', TrueFalseEditorPage, () => useTrueFalseEditorStore().trueFalse],
  ['fill-blanks', FillBlanksEditorPage, () => useFillBlanksEditorStore().fillBlanks],
  ['anagram', AnagramEditorPage, () => useAnagramEditorStore().activity],
  ['combo', ComboEditorPage, () => useComboEditorStore().activity],
  ['crossword', CrosswordEditorPage, () => useCrosswordEditorStore().activity],
  ['flip-pairs', FlipPairsEditorPage, () => useFlipPairsEditorStore().activity],
  ['group-sort', GroupSortEditorPage, () => useGroupSortEditorStore().activity],
  ['missing-letters', MissingLettersEditorPage, () => useMissingLettersEditorStore().activity],
  ['puzzle', PuzzleEditorPage, () => usePuzzleEditorStore().activity],
  ['rank-order', RankOrderEditorPage, () => useRankOrderEditorStore().activity],
  ['short-answer', ShortAnswerEditorPage, () => useShortAnswerEditorStore().activity],
  ['word-search', WordSearchEditorPage, () => useWordSearchEditorStore().activity],
]
const QUIZ = EDITORS[0]!

const OWNER_ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const OTHER_ID = '7a1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const ACTIVITY_ID = '1b2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f'
const SIGNED_IN_HINT_KEY = 'nataskium-signed-in'
const NOTICE = '.session-ended-notice'
const TITLE = 'Черновик учителя'

// Шпион ставится до первого useSessionSync: экземпляр на вкладку запоминает функцию refresh
const refresh = vi.spyOn(authApi, 'refresh')

function session(id: string, accessToken = `access-${id}`): AuthSessionResponse {
  return { accessToken, teacher: { id, email: 'qa@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false } }
}

function savedQuiz(input: QuizInput) {
  return {
    quiz: {
      ...input,
      id: ACTIVITY_ID,
      shareToken: 'abcdefghijklmnopqrstuv',
      joinCode: '1234',
      updatedAt: '2027-01-02T10:00:00.000Z',
      questions: input.questions.map((question) => ({
        ...question,
        imageUrl: null,
        options: question.options.map((option) => ({ ...option, imageUrl: null })),
      })),
    },
  }
}

let wrapper: VueWrapper | undefined
// Сообщение из соседней вкладки
let deliver: (data: unknown) => void
let closeSync: () => void

beforeEach(async () => {
  refresh.mockReset()
  localStorage.clear()
  const auth = useAuthStore()
  auth.clearSession()
  auth.setSession(session(OWNER_ID))
  const sync = createSessionSync(auth, {
    createChannel: () => ({
      postMessage: () => undefined,
      addEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) => {
        deliver = (data) => listener({ data } as MessageEvent<unknown>)
      },
      close: () => undefined,
    }) as unknown as BroadcastChannel,
  })
  closeSync = sync.close
  await useNuxtApp().$i18n.setLocale('ru')
  await useRouter().push('/teacher')
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  closeSync()
})

async function openEditor([, Page, draft]: Editor, title = TITLE) {
  wrapper = await mountSuspended(TeacherLayout, { route: '/teacher', slots: { default: Page }, attachTo: document.body })
  await flushPromises()
  if (title !== '') draft().title = title
  await nextTick()
  return wrapper
}

// Сервер отказал в продлении: так узнаёт о конце сессии любой запрос
async function endSession(): Promise<void> {
  refresh.mockRejectedValue(new ApiError(401))
  await authorizedRequest(() => Promise.reject(new ApiError(401))).catch(() => undefined)
  await flushPromises()
}

describe.each(EDITORS)('%s: сессия закончилась при несохранённом черновике', (...editor) => {
  const draft = editor[2]

  it('редактор и текст остаются, сообщение зовёт войти в новой вкладке, вход того же учителя продолжает работу', async () => {
    const layout = await openEditor(editor)
    await endSession()

    expect(useAuthStore().isAuthenticated).toBe(false)
    expect(layout.find('form').exists()).toBe(true)
    expect(draft().title).toBe(TITLE)
    expect(layout.get(NOTICE).attributes('role')).toBe('alert')
    const link = layout.get(`${NOTICE} a`)
    expect(link.attributes()).toMatchObject({ href: '/auth/login', target: '_blank' })
    expect(link.attributes('rel')).toContain('noopener')

    deliver({ type: 'session', session: session(OWNER_ID, 'access-new') })
    await flushPromises()

    expect(layout.find(NOTICE).exists()).toBe(false)
    expect(layout.find('form').exists()).toBe(true)
    expect(draft().title).toBe(TITLE)
    expect(useRouter().currentRoute.value.path).toBe('/teacher')
    await expect(authorizedRequest(async (token) => token)).resolves.toBe('access-new')
  })

  it('вошёл другой учитель — черновик стёрт сразу, редактор закрыт', async () => {
    const layout = await openEditor(editor)
    await endSession()

    deliver({ type: 'session', session: session(OTHER_ID) })
    expect(draft().title).toBe('')
    await flushPromises()

    expect(layout.find('form').exists()).toBe(false)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/'))
  })

  it('черновика нет — как раньше: кабинет закрывается', async () => {
    const layout = await openEditor(editor, '')
    await endSession()

    expect(layout.find('.teacher-layout').exists()).toBe(false)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/'))
  })
})

describe('конец сессии: границы', () => {
  it('сохранение, на котором закончилась сессия, после входа проходит с дописанным текстом', async () => {
    const layout = await openEditor(QUIZ)
    const store = useQuizEditorStore()
    store.quiz.questions[0]!.text = 'Столица Франции?'
    store.quiz.questions[0]!.options.forEach((option, index) => (option.text = `Город ${index}`))
    store.quiz.questions[0]!.options[0]!.isCorrect = true
    const create = vi.spyOn(quizApi, 'create').mockRejectedValueOnce(new ApiError(401))
    refresh.mockRejectedValue(new ApiError(401))

    expect(await store.save()).toBe(false)
    await flushPromises()
    expect(layout.find(NOTICE).exists()).toBe(true)
    expect(store.saveStatus).toBe('failed')
    store.quiz.title = 'Дописано без сессии'
    expect(await store.save()).toBe(false)
    expect(create).toHaveBeenCalledOnce()

    deliver({ type: 'session', session: session(OWNER_ID, 'access-new') })
    create.mockImplementation(async (input) => savedQuiz(input))
    expect(await store.save()).toBe(true)
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Дописано без сессии' }), 'access-new')
    create.mockRestore()
  })

  it('без сессии запросы от имени учителя не отправляются', async () => {
    await openEditor(QUIZ)
    await endSession()
    refresh.mockClear()
    const request = vi.fn()

    await expect(authorizedRequest(request)).rejects.toMatchObject({ status: 401 })

    expect(request).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it.each([['при открытой сессии', false], ['после конца сессии', true]])('явный выход %s стирает черновик', async (_name, isEnded) => {
    const layout = await openEditor(QUIZ)
    if (isEnded) await endSession()

    deliver({ type: 'logout' })
    expect(useQuizEditorStore().quiz.title).toBe('')
    await flushPromises()

    expect(layout.find('.teacher-layout').exists()).toBe(false)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/'))
  })

  it('сессия ещё открыта, тот же учитель вошёл в соседней вкладке — черновик остаётся', async () => {
    const layout = await openEditor(QUIZ)

    deliver({ type: 'session', session: session(OWNER_ID, 'access-new') })
    await flushPromises()

    expect(layout.find('form').exists()).toBe(true)
    expect(useQuizEditorStore().quiz.title).toBe(TITLE)
  })

  it('сессия ещё открыта, вошёл другой учитель — черновик стёрт', async () => {
    await openEditor(QUIZ)
    deliver({ type: 'session', session: session(OTHER_ID) })
    expect(useQuizEditorStore().quiz.title).toBe('')
  })

  it.each([['тот же учитель', OWNER_ID, TITLE], ['другой учитель', OTHER_ID, '']])(
    'соседняя вкладка восстановила сессию через refresh: %s',
    async (_name, id, title) => {
      await openEditor(QUIZ)
      await endSession()
      deliver({ type: 'refresh', session: session(id) })
      expect(useQuizEditorStore().quiz.title).toBe(title)
      expect(useAuthStore().teacher?.id).toBe(id)
    },
  )

  it.each([['тот же учитель', OWNER_ID, TITLE], ['другой учитель', OTHER_ID, '']])(
    'сообщение о входе не дошло: при возврате на вкладку сессия берётся через refresh, %s',
    async (_name, id, title) => {
      await openEditor(QUIZ)
      await endSession()
      refresh.mockClear()
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()
      expect(refresh).not.toHaveBeenCalled()

      localStorage.setItem(SIGNED_IN_HINT_KEY, '1')
      refresh.mockResolvedValue(session(id))
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()

      expect(refresh).toHaveBeenCalledOnce()
      expect(useAuthStore().teacher?.id).toBe(id)
      expect(useQuizEditorStore().quiz.title).toBe(title)
    },
  )

  it.each([['открыта', false], ['уже закончилась', true]])(
    'учитель сменил забытый пароль в соседней вкладке, сессия здесь %s — черновик ждёт входа',
    async (_name, isEnded) => {
      const layout = await openEditor(QUIZ)
      if (isEnded) await endSession()

      deliver({ type: 'expired' })
      await flushPromises()
      expect(useAuthStore().accessToken).toBeNull()
      expect(layout.find(NOTICE).exists()).toBe(true)
      expect(useQuizEditorStore().quiz.title).toBe(TITLE)

      deliver({ type: 'session', session: session(OTHER_ID) })
      expect(useQuizEditorStore().quiz.title).toBe('')
    },
  )

  it('пароль сменили, тот же учитель вошёл с новым — черновик сохраняется', async () => {
    await openEditor(QUIZ)
    const store = useQuizEditorStore()
    store.quiz.questions[0]!.text = 'Столица Франции?'
    store.quiz.questions[0]!.options.forEach((option, index) => (option.text = `Город ${index}`))
    deliver({ type: 'expired' })
    deliver({ type: 'session', session: session(OWNER_ID, 'access-new') })
    const create = vi.spyOn(quizApi, 'create').mockImplementation(async (input) => savedQuiz(input))

    expect(await store.save()).toBe(true)
    expect(create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: TITLE }), 'access-new')
    create.mockRestore()
  })

  it('аккаунт удалён через Google в соседней вкладке — она рассылает выход, и черновик стирается', async () => {
    const otherTab = new BroadcastChannel('nataskium-auth')
    const received: unknown[] = []
    otherTab.addEventListener('message', (event) => received.push(event.data))
    refresh.mockRejectedValue(new ApiError(401))
    const deleted = await mountSuspended(AccountDeletedPage, { route: '/auth/account-deleted?status=deleted' })
    await vi.waitFor(() => expect(received).toEqual([{ type: 'logout' }]))
    deleted.unmount()
    otherTab.close()

    useAuthStore().setSession(session(OWNER_ID))
    await openEditor(QUIZ)
    deliver(received[0])
    expect(useQuizEditorStore().quiz.title).toBe('')
  })

  it('пароль сменили, а черновика нет — кабинет закрывается, как раньше', async () => {
    const layout = await openEditor(QUIZ, '')
    deliver({ type: 'expired' })
    await flushPromises()
    expect(layout.find('.teacher-layout').exists()).toBe(false)
  })

  it('строка с кодом задания не возвращается в шапку, пока видно сообщение', async () => {
    await openEditor(QUIZ)
    await vi.waitFor(() => expect(document.documentElement.classList).toContain('teacher-cabinet'))
    await endSession()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(document.documentElement.classList).toContain('teacher-cabinet')
  })

  it('сохранение дошло, но сессия закончилась до ответа: после входа правка сохраняется без ложного конфликта', async () => {
    await openEditor(QUIZ)
    const store = useQuizEditorStore()
    store.id = ACTIVITY_ID
    store.quiz.questions[0]!.text = 'Столица Франции?'
    store.quiz.questions[0]!.options.forEach((option, index) => (option.text = `Город ${index}`))
    let stored = JSON.parse(JSON.stringify(store.quiz)) as typeof store.quiz
    vi.spyOn(quizApi, 'get').mockImplementation(async () => savedQuiz(stored))
    const update = vi.spyOn(quizApi, 'update').mockImplementationOnce(async (_id, input) => {
      stored = input
      useAuthStore().clearSession('expired')
      return savedQuiz(stored)
    })
    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('failed')

    deliver({ type: 'session', session: session(OWNER_ID, 'access-new') })
    store.quiz.title = 'Дописано'
    update.mockRejectedValueOnce(new ApiError(412)).mockImplementationOnce(async (_id, input) => {
      stored = input
      return savedQuiz(stored)
    })
    expect(await store.save()).toBe(true)
    expect(stored.title).toBe('Дописано')
    vi.mocked(quizApi.get).mockRestore()
    update.mockRestore()
  })

  it('повторный отказ в продлении черновик не стирает', async () => {
    const layout = await openEditor(QUIZ)
    await endSession()
    localStorage.setItem(SIGNED_IN_HINT_KEY, '1')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()

    expect(layout.find(NOTICE).exists()).toBe(true)
    expect(useQuizEditorStore().quiz.title).toBe(TITLE)
  })

  it('учитель ушёл из редактора без входа — прошлый вход закрыт, и страница, куда он шёл, остаётся', async () => {
    const layout = await openEditor(QUIZ)
    await endSession()
    const { loginVersion } = useAuthStore()
    await useRouter().push('/auth/login')

    layout.unmount()
    wrapper = undefined
    await flushPromises()

    expect(useAuthStore().isSessionEnded).toBe(false)
    expect(useAuthStore().loginVersion).toBeGreaterThan(loginVersion)
    expect(useRouter().currentRoute.value.path).toBe('/auth/login')
  })

  it('учитель подтвердил уход в другой раздел кабинета — черновик стёрт до перехода, второго вопроса не будет', async () => {
    const layout = await openEditor(QUIZ)
    await endSession()
    const to = useRouter().resolve('/teacher/settings')

    await useNuxtApp().runWithContext(() => teacherAuth(to as never, useRouter().currentRoute.value))
    expect(useQuizEditorStore().isDirty).toBe(false)
    await flushPromises()

    expect(layout.find('.teacher-layout').exists()).toBe(false)
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe('/'))
  })

  it('id учителя не попадает в хранилища браузера', async () => {
    await openEditor(QUIZ)
    await endSession()
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])).not.toContain(OWNER_ID)
    expect(JSON.stringify(useAuthStore().$state)).not.toContain(OWNER_ID)
  })
})
