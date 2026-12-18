import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { quizApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import { useAuthStore } from '@/features/auth'
import QuizEditorPage from '@/pages/QuizEditorPage.vue'
import { useQuizEditorStore } from './store'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const TEACHER = { id: 't1', email: 'qa-anna@example.test', displayName: 'Анна', hasPassword: true, hasGoogle: false }
const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'

const LOADED_REVISION = '2026-12-16T10:00:00.000Z'
const SAVED_REVISION = '2026-12-16T10:01:00.000Z'

function saved(input: Parameters<typeof quizApi.create>[0], updatedAt = LOADED_REVISION) {
  const questions = input.questions.map((question) => ({
    ...question,
    imageUrl: null,
    options: question.options.map((option) => ({ ...option, imageUrl: null })),
  }))
  return { quiz: { ...input, id: ID, shareToken: SHARE_TOKEN, joinCode: '1234', updatedAt, questions } }
}

const mounted: { unmount: () => void }[] = []

beforeEach(() => {
  vi.restoreAllMocks()
  navigateToMock.mockReset()
  useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

async function mountNew() {
  const wrapper = await mountSuspended(QuizEditorPage)
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function fillValidQuiz(wrapper: Awaited<ReturnType<typeof mountNew>>) {
  await wrapper.find('.quiz-editor__title-input').setValue('Столицы')
  useQuizEditorStore().quiz.group = 'other'
  await wrapper.find('.question-card__text').setValue('Столица Франции?')
  const options = wrapper.findAll('.question-card__option-text')
  const names = ['Париж', 'Лион', 'Ницца', 'Лилль']
  for (const [index, option] of options.entries()) await option.setValue(names[index] ?? '')
}

describe('Редактор викторины: создание', () => {
  it('«Сохранить» вызывает quizApi.create и меняет адрес на /teacher/quiz/<id>', async () => {
    const create = vi.spyOn(quizApi, 'create').mockImplementation(async (input) => saved(input))
    const wrapper = await mountNew()
    await fillValidQuiz(wrapper)

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Столицы', showAnswers: true, gradingScale: null }), 'access-1')
    expect(navigateToMock).toHaveBeenCalledWith(`/teacher/quiz/${ID}`, { replace: true })
  })

  it('пустая форма не уходит на сервер: ошибки у полей', async () => {
    const create = vi.spyOn(quizApi, 'create')
    const wrapper = await mountNew()

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(create).not.toHaveBeenCalled()
    expect(wrapper.find('.quiz-editor__field-error').text()).toBe('Заполните это поле')
    expect(wrapper.find('.question-card__error').exists()).toBe(true)
  })

  it('ошибка 400 с issues — текст у поля вопроса', async () => {
    vi.spyOn(quizApi, 'create').mockRejectedValue(
      new ApiError(400, [{ path: ['questions', '0', 'text'], message: 'Text is required' }]),
    )
    const wrapper = await mountNew()
    await fillValidQuiz(wrapper)

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.question-card__error').text()).toBe('Заполните это поле')
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('409 при создании — сообщение о лимите заданий', async () => {
    vi.spyOn(quizApi, 'create').mockRejectedValue(new ApiError(409))
    const wrapper = await mountNew()
    await fillValidQuiz(wrapper)

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.quiz-editor__error-text').text()).toBe(
      'Достигнут лимит: не больше 100 заданий. Удалите ненужные, чтобы создать новое.',
    )
  })

  it('413 — «Викторина слишком большая»', async () => {
    vi.spyOn(quizApi, 'create').mockRejectedValue(new ApiError(413))
    const wrapper = await mountNew()
    await fillValidQuiz(wrapper)

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.quiz-editor__error-text').text()).toBe('Викторина слишком большая')
  })
})

describe('Редактор викторины: загрузка', () => {
  it('404 — «Задание не найдено» и ссылка в «Мои задания»', async () => {
    vi.spyOn(quizApi, 'get').mockRejectedValue(new ApiError(404))
    const wrapper = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    mounted.push(wrapper)
    await flushPromises()

    expect(wrapper.text()).toContain('Задание не найдено')
    expect(wrapper.find('.quiz-editor__back-link').attributes('href')).toBe('/teacher')
  })

  it('сохранение показывает плашку со ссылкой «Пройти задание», настройки видны прямо в форме', async () => {
    const quiz = saved({ title: 'Дроби', showAnswers: true, shuffleQuestions: false, gradingScale: null, customGradingScale: null, introTheme: 'nataskium-night' as const, group: 'other', timer: { mode: 'none' }, questions: [{ text: 'Q', imageId: null, options: [{ text: 'a', isCorrect: true, imageId: null }, { text: 'b', isCorrect: false, imageId: null }] }] })
    vi.spyOn(quizApi, 'get').mockResolvedValue(quiz)
    const update = vi.spyOn(quizApi, 'update').mockResolvedValue(quiz)
    const wrapper = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    mounted.push(wrapper)
    await flushPromises()

    expect(wrapper.find('.activity-settings').exists()).toBe(true)

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(update).toHaveBeenCalled()
    expect(wrapper.find('.quiz-editor__saved-try').attributes('href')).toBe(`/play/${SHARE_TOKEN}`)
  })
})

const FETCHED = saved({
  title: 'Дроби',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: null,
  customGradingScale: null,
  introTheme: 'nataskium-night' as const,
  group: 'other',
  timer: { mode: 'none' },
  questions: [{ text: 'Q', imageId: null, options: [{ text: 'a', isCorrect: true, imageId: null }, { text: 'b', isCorrect: false, imageId: null }] }],
})

describe('Редактор викторины: состояние между заходами', () => {
  it('переход после создания не сбрасывает store и не грузит заново', async () => {
    vi.spyOn(quizApi, 'create').mockImplementation(async (input) => saved(input))
    const get = vi.spyOn(quizApi, 'get')
    const wrapper = await mountNew()
    await fillValidQuiz(wrapper)
    // Как в роутере: navigateTo завершается, когда новая страница уже показана
    let finishNavigation: () => void = () => undefined
    navigateToMock.mockReturnValue(new Promise<void>((resolve) => (finishNavigation = resolve)))
    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    const next = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    mounted.push(next)
    wrapper.unmount()
    mounted.shift()
    finishNavigation()
    await flushPromises()

    expect(get).not.toHaveBeenCalled()
    expect(useQuizEditorStore().id).toBe(ID)
    expect(next.find('.activity-settings').exists()).toBe(true)
  })

  it('уход из редактора сбрасывает правки: повторный заход берёт данные с сервера', async () => {
    const get = vi.spyOn(quizApi, 'get').mockResolvedValue(FETCHED)
    const first = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    await flushPromises()
    await first.find('.quiz-editor__title-input').setValue('Изменено')
    expect(useQuizEditorStore().isDirty).toBe(true)
    first.unmount()

    const second = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    mounted.push(second)
    await flushPromises()

    expect(get).toHaveBeenCalledTimes(2)
    expect(useQuizEditorStore().isDirty).toBe(false)
    expect(second.find<HTMLInputElement>('.quiz-editor__title-input').element.value).toBe('Дроби')
  })

  it('начатая новая викторина после ухода открывается пустой', async () => {
    const first = await mountNew()
    await first.find('.quiz-editor__title-input').setValue('Черновик')
    first.unmount()
    mounted.length = 0

    const second = await mountNew()
    expect(second.find<HTMLInputElement>('.quiz-editor__title-input').element.value).toBe('')
  })
})

describe('Редактор викторины: переключатель «правильный»', () => {
  it('выбирает другой правильный ответ в вопросе из двух вариантов', async () => {
    const wrapper = await mountNew()
    const question = useQuizEditorStore().quiz.questions[0]!
    question.options.splice(2)
    await flushPromises()

    const choices = wrapper.findAll<HTMLInputElement>('.question-card__correct')
    expect(choices.map((choice) => choice.element.type)).toEqual(['radio', 'radio'])
    expect(choices.map((choice) => choice.element.checked)).toEqual([true, false])
    await choices[1]!.setValue(true)
    expect(question.options.map((option) => option.isCorrect)).toEqual([false, true])
  })

  it('последний верный и последний неверный варианты заблокированы с пояснением', async () => {
    const wrapper = await mountNew()
    const boxes = wrapper.findAll('.question-card__correct')

    expect(boxes[0]?.attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('.question-card__remove-option')[0]?.attributes('disabled')).toBeDefined()
    expect(boxes[0]?.attributes('title')).toContain('Нельзя изменить')
    expect(boxes[1]?.attributes('disabled')).toBeUndefined()

    for (const index of [1, 2]) await boxes[index]?.setValue(true)
    expect(wrapper.findAll('.question-card__correct')[3]?.attributes('disabled')).toBeDefined()
  })
})

describe('Редактор викторины: передача после создания', () => {
  it('передача на другой id не пропускает загрузку', async () => {
    const get = vi.spyOn(quizApi, 'get').mockResolvedValue(FETCHED)
    useQuizEditorStore().handoverId = 'other-id'

    const wrapper = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    mounted.push(wrapper)
    await flushPromises()

    expect(get).toHaveBeenCalledTimes(1)
  })

  it('reset во время незавершённого load: поздний ответ не применяется', async () => {
    let resolveGet: (value: typeof FETCHED) => void = () => undefined
    vi.spyOn(quizApi, 'get').mockReturnValue(new Promise((resolve) => (resolveGet = resolve)))
    const store = useQuizEditorStore()
    const pending = store.load(ID)

    store.reset()
    resolveGet(FETCHED)
    await pending

    expect(store.id).toBeNull()
    expect(store.loadStatus).toBe('idle')
    expect(store.quiz.title).toBe('')
  })
})

describe('Редактор викторины: встроенные настройки', () => {
  it('переключение «Показывать ответы» помечает форму изменённой и сохраняется только по «Сохранить»', async () => {
    vi.spyOn(quizApi, 'get').mockResolvedValue(FETCHED)
    const update = vi.spyOn(quizApi, 'update').mockImplementation(async (_id, input) => saved(input))
    const wrapper = await mountSuspended(QuizEditorPage, { props: { quizId: ID } })
    mounted.push(wrapper)
    await flushPromises()

    await wrapper.find<HTMLInputElement>('#quiz-show-answers').setValue(false)
    await flushPromises()

    expect(useQuizEditorStore().quiz.showAnswers).toBe(false)
    expect(useQuizEditorStore().isDirty).toBe(true)
    expect(update).not.toHaveBeenCalled()

    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()

    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ showAnswers: false }), 'access-1', LOADED_REVISION)
    expect(useQuizEditorStore().isDirty).toBe(false)
  })
})

describe('Редактор викторины: таймер в настройках', () => {
  function withTimer(timer: Parameters<typeof saved>[0]['timer']) {
    return saved({
      title: 'Дроби',
      showAnswers: true,
      shuffleQuestions: false,
      gradingScale: null,
      customGradingScale: null,
      introTheme: 'nataskium-night' as const,
      group: 'other',
      timer,
      questions: [{ text: 'Q', imageId: null, options: [{ text: 'a', isCorrect: true, imageId: null }, { text: 'b', isCorrect: false, imageId: null }] }],
    })
  }

  async function mountLoaded(timer: Parameters<typeof saved>[0]['timer'], attachTo?: HTMLElement) {
    const quiz = withTimer(timer)
    vi.spyOn(quizApi, 'get').mockResolvedValue(quiz)
    const update = vi.spyOn(quizApi, 'update').mockImplementation(async (_id, input) => saved(input, SAVED_REVISION))
    const wrapper = await mountSuspended(QuizEditorPage, { props: { quizId: ID }, attachTo })
    mounted.push(wrapper)
    await flushPromises()
    return { wrapper, update }
  }

  const modeInput = (wrapper: Awaited<ReturnType<typeof mountNew>>, index: number) =>
    wrapper.findAll<HTMLInputElement>('input[name="quiz-timer"]')[index]!
  const NONE = 0
  const STOPWATCH = 1
  const LIMIT = 2
  const minutesInput = (wrapper: Awaited<ReturnType<typeof mountNew>>) => wrapper.find<HTMLInputElement>('#quiz-time-limit')

  async function typeMinutes(wrapper: Awaited<ReturnType<typeof mountNew>>, text: string) {
    const input = minutesInput(wrapper)
    input.element.value = text
    await input.trigger('input')
    await input.trigger('change')
    await flushPromises()
  }

  async function submit(wrapper: Awaited<ReturnType<typeof mountNew>>) {
    await wrapper.find('.quiz-editor__form').trigger('submit')
    await flushPromises()
  }

  it('три режима в группе, выбран сохранённый, поле минут скрыто', async () => {
    const { wrapper } = await mountLoaded({ mode: 'none' })
    expect(wrapper.findAll('input[name="quiz-timer"]')).toHaveLength(3)
    expect(modeInput(wrapper, NONE).element.checked).toBe(true)
    expect(minutesInput(wrapper).exists()).toBe(false)
  })

  it('«Секундомер» обновляет store, помечает isDirty и сохраняется по «Сохранить»', async () => {
    const { wrapper, update } = await mountLoaded({ mode: 'none' })
    await modeInput(wrapper, STOPWATCH).setValue(true)
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    expect(useQuizEditorStore().isDirty).toBe(true)
    expect(minutesInput(wrapper).exists()).toBe(false)

    await submit(wrapper)
    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ timer: { mode: 'stopwatch' } }), 'access-1', LOADED_REVISION)
  })

  it('«Лимит» ставит 600 с по умолчанию, показывает поле с 10 минутами и сохраняется по «Сохранить»', async () => {
    const { wrapper, update } = await mountLoaded({ mode: 'none' })
    await modeInput(wrapper, LIMIT).setValue(true)
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    expect(minutesInput(wrapper).element.value).toBe('10')

    await submit(wrapper)
    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ timer: { mode: 'limit', seconds: 600 } }), 'access-1', LOADED_REVISION)
  })

  it('возврат на «Без таймера» прячет поле и сохраняет { mode: "none" } без seconds', async () => {
    const { wrapper, update } = await mountLoaded({ mode: 'limit', seconds: 600 })
    await modeInput(wrapper, NONE).setValue(true)
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    expect(minutesInput(wrapper).exists()).toBe(false)

    await submit(wrapper)
    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ timer: { mode: 'none' } }), 'access-1', LOADED_REVISION)
  })

  it('загруженный лимит 900 с показан как «15» минут', async () => {
    const { wrapper } = await mountLoaded({ mode: 'limit', seconds: 900 })
    expect(modeInput(wrapper, LIMIT).element.checked).toBe(true)
    expect(minutesInput(wrapper).element.value).toBe('15')
  })

  it.each([['0'], ['181'], [''], ['5.5']])('значение «%s» блокирует «Сохранить», показывает ошибку и переводит фокус', async (text) => {
    const { wrapper, update } = await mountLoaded({ mode: 'limit', seconds: 900 }, document.body)
    await typeMinutes(wrapper, text)
    await submit(wrapper)

    expect(update).not.toHaveBeenCalled()
    expect(wrapper.find('#quiz-time-limit-error').attributes('role')).toBe('alert')
    expect(wrapper.find('#quiz-time-limit-error').text()).not.toBe('')
    expect(minutesInput(wrapper).attributes('aria-invalid')).toBe('true')
    expect(minutesInput(wrapper).attributes('aria-describedby')).toContain('quiz-time-limit-error')
    expect(document.activeElement?.id).toBe('quiz-time-limit')
    expect(useQuizEditorStore().quiz.timer).toEqual({ mode: 'limit', seconds: 900 })
  })

  it('дробное значение — ошибка про целое число, выход за границы — про диапазон', async () => {
    const { wrapper } = await mountLoaded({ mode: 'limit', seconds: 900 })
    await typeMinutes(wrapper, '5.5')
    expect(wrapper.find('#quiz-time-limit-error').text()).toBe('Введите целое число минут')
    await typeMinutes(wrapper, '181')
    expect(wrapper.find('#quiz-time-limit-error').text()).toBe('Введите число от 1 до 180')
  })

  it('корректное значение обновляет минуты × 60, убирает ошибку и сохраняется по «Сохранить»', async () => {
    const { wrapper, update } = await mountLoaded({ mode: 'limit', seconds: 900 })
    await typeMinutes(wrapper, '0')
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(true)

    await typeMinutes(wrapper, '20')
    expect(update).not.toHaveBeenCalled()
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(false)
    expect(minutesInput(wrapper).attributes('aria-invalid')).toBe('false')

    await submit(wrapper)
    expect(update).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ timer: { mode: 'limit', seconds: 1200 } }), 'access-1', LOADED_REVISION)
  })

  it('границы 1 и 180 минут допустимы', async () => {
    const { wrapper, update } = await mountLoaded({ mode: 'limit', seconds: 900 })
    await typeMinutes(wrapper, '1')
    await submit(wrapper)
    await typeMinutes(wrapper, '180')
    await submit(wrapper)
    expect(update).toHaveBeenNthCalledWith(1, ID, expect.objectContaining({ timer: { mode: 'limit', seconds: 60 } }), 'access-1', LOADED_REVISION)
    expect(update).toHaveBeenNthCalledWith(2, ID, expect.objectContaining({ timer: { mode: 'limit', seconds: 10800 } }), 'access-1', SAVED_REVISION)
  })

  it('совместная валидация: показывает ошибки контента и минут вместе, а после исправления контента снимает старые fieldErrors и фокусирует минуты', async () => {
    const { wrapper, update } = await mountLoaded({ mode: 'limit', seconds: 900 }, document.body)
    await wrapper.find('.quiz-editor__title-input').setValue('')
    await typeMinutes(wrapper, '0')

    await submit(wrapper)
    expect(update).not.toHaveBeenCalled()
    expect(wrapper.find('.quiz-editor__field-error').exists()).toBe(true)
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(true)
    expect(document.activeElement?.id).toBe('quiz-title')

    await wrapper.find('.quiz-editor__title-input').setValue('Дроби')
    await submit(wrapper)
    expect(update).not.toHaveBeenCalled()
    expect(useQuizEditorStore().fieldErrors).toEqual({})
    expect(wrapper.find('#quiz-time-limit-error').exists()).toBe(true)
    expect(document.activeElement?.id).toBe('quiz-time-limit')
  })

  it('toQuizInput переносит timer: загрузка с сервера кладёт его в форму и в отправляемые данные', async () => {
    vi.spyOn(quizApi, 'get').mockResolvedValue(withTimer({ mode: 'limit', seconds: 1800 }))
    const store = useQuizEditorStore()
    await store.load(ID)
    expect(store.quiz.timer).toEqual({ mode: 'limit', seconds: 1800 })
    expect(store.isDirty).toBe(false)
    const update = vi.spyOn(quizApi, 'update').mockImplementation(async (_id, input) => saved(input))
    await store.save()
    expect(update).toHaveBeenCalledWith(ID, expect.objectContaining({ timer: { mode: 'limit', seconds: 1800 } }), 'access-1', LOADED_REVISION)
  })
})
