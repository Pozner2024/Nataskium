import { MAX_OPTIONS, MAX_QUESTIONS, MIN_OPTIONS } from '@nataskium/shared/schemas'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'
import { quizApi } from '@/entities/quiz'
import { useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import { useQuizEditorStore } from './store'

let store: ReturnType<typeof useQuizEditorStore>

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().setSession({ accessToken: 'access-1', teacher: { id: 't1', email: 'a@example.test', displayName: 'A', hasPassword: true, hasGoogle: false } })
  store = useQuizEditorStore()
})

describe('useQuizEditorStore: вопросы', () => {
  it('addQuestion добавляет вопрос и раскрывает его', () => {
    store.addQuestion()
    expect(store.quiz.questions).toHaveLength(2)
    expect(store.expandedIndex).toBe(1)
  })

  it('на 50-м вопросе addQuestion ничего не добавляет', () => {
    while (store.quiz.questions.length < MAX_QUESTIONS) store.addQuestion()
    store.addQuestion()
    expect(store.quiz.questions).toHaveLength(MAX_QUESTIONS)
  })

  it('removeQuestion не удаляет единственный вопрос', () => {
    store.removeQuestion(0)
    expect(store.quiz.questions).toHaveLength(1)
  })
})

describe('useQuizEditorStore: варианты', () => {
  it('addOption не больше 6 вариантов', () => {
    for (let i = 0; i < 10; i++) store.addOption(0)
    expect(store.quiz.questions[0]?.options).toHaveLength(MAX_OPTIONS)
  })

  it('removeOption при 2 вариантах не удаляет', () => {
    store.removeOption(0, 3)
    store.removeOption(0, 2)
    store.removeOption(0, 1)
    expect(store.quiz.questions[0]?.options).toHaveLength(MIN_OPTIONS)
  })

  it('removeOption не оставляет вопрос без верного варианта', () => {
    store.removeOption(0, 0)
    expect(store.quiz.questions[0]?.options.some((option) => option.isCorrect)).toBe(true)
  })

  it('toggleCorrect не снимает последний верный', () => {
    store.toggleCorrect(0, 0)
    expect(store.quiz.questions[0]?.options[0]?.isCorrect).toBe(true)
  })

  it('toggleCorrect не делает верными все варианты', () => {
    for (const index of [1, 2, 3]) store.toggleCorrect(0, index)
    expect(store.quiz.questions[0]?.options.filter((option) => !option.isCorrect)).toHaveLength(1)
    expect(store.quiz.questions[0]?.options[3]?.isCorrect).toBe(false)
  })
})

describe('useQuizEditorStore: isDirty', () => {
  it('новая викторина не изменена, правка включает isDirty', () => {
    expect(store.isDirty).toBe(false)
    store.quiz.title = 'Дроби'
    store.quiz.group = 'other'
    expect(store.isDirty).toBe(true)
  })

  it('после save с пробелами по краям isDirty = false', async () => {
    vi.spyOn(quizApi, 'create').mockImplementation(async (input) => ({
      quiz: {
        ...input,
        id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b',
        shareToken: 'abcdefghijklmnopqrstuv',
        joinCode: '1234',
        questions: input.questions.map((question) => ({
          ...question,
          imageUrl: null,
          options: question.options.map((option) => ({ ...option, imageUrl: null })),
        })),
      },
    }))
    store.quiz.title = 'Дроби '
    store.quiz.group = 'other'
    store.quiz.questions[0]!.text = 'Q'
    store.quiz.questions[0]!.options.forEach((option, index) => {
      option.text = `o${index}`
    })
    expect(await store.save()).toBe(true)
    expect(store.isDirty).toBe(false)
  })
})

describe('useQuizEditorStore: правки во время сохранения', () => {
  it('поле, изменённое во время save, остаётся после ответа, isDirty = true', async () => {
    let resolveCreate: (value: Awaited<ReturnType<typeof quizApi.create>>) => void = () => undefined
    vi.spyOn(quizApi, 'create').mockReturnValue(new Promise((resolve) => (resolveCreate = resolve)))
    store.quiz.title = 'Старое'
    store.quiz.group = 'other'
    store.quiz.questions[0]!.text = 'Q'
    store.quiz.questions[0]!.options.forEach((option, index) => {
      option.text = `o${index}`
    })
    const pending = store.save()

    store.quiz.title = 'Новое'
    resolveCreate({ quiz: { ...JSON.parse(JSON.stringify(store.quiz)), title: 'Старое', id: '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b', shareToken: 'abcdefghijklmnopqrstuv', joinCode: '1234' } })
    await pending

    expect(store.quiz.title).toBe('Новое')
    expect(store.id).toBe('6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b')
    expect(store.isDirty).toBe(true)
  })
})

const IMAGE = { id: '1b2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f', url: 'https://storage.example.test/quiz-images/1b2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f.webp' }
const OPTION_IMAGE = { id: '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f', url: 'https://storage.example.test/quiz-images/2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f.webp' }
const QUIZ_ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'

function fillTexts(): void {
  store.quiz.title = 'Животные'
  store.quiz.group = 'other'
  store.quiz.questions[0]!.text = 'Где кошка?'
  store.quiz.questions[0]!.options.forEach((option, index) => {
    option.text = `o${index}`
  })
}

describe('useQuizEditorStore: ревизия', () => {
  it.each([412, 428])('запоминает ревизию после сохранения и оставляет черновик после %i', async (status) => {
    const firstRevision = '2026-12-16T08:00:00.000Z'
    const savedRevision = '2026-12-16T08:00:00.001Z'
    fillTexts()
    const loaded = {
      quiz: {
        ...store.quiz,
        id: QUIZ_ID,
        shareToken: SHARE_TOKEN,
        joinCode: '1234',
        updatedAt: firstRevision,
        questions: store.quiz.questions.map((question) => ({
          ...question,
          imageUrl: null,
          options: question.options.map((option) => ({ ...option, imageUrl: null })),
        })),
      },
    }
    const get = vi.spyOn(quizApi, 'get').mockResolvedValue(loaded)
    const update = vi.spyOn(quizApi, 'update')
      .mockResolvedValueOnce({ quiz: { ...loaded.quiz, title: 'Сохранено', updatedAt: savedRevision } })
      .mockRejectedValue(new ApiError(status))
    try {
      await store.load(QUIZ_ID)
      store.quiz.title = 'Сохранено'
      expect(await store.save()).toBe(true)
      expect(update).toHaveBeenNthCalledWith(1, QUIZ_ID, expect.objectContaining({ title: 'Сохранено' }), 'access-1', firstRevision)

      store.quiz.title = 'Мой черновик'
      store.setQuestionImage(0, IMAGE)
      expect(await store.save()).toBe(false)
      expect(update).toHaveBeenNthCalledWith(2, QUIZ_ID, expect.objectContaining({ title: 'Мой черновик' }), 'access-1', savedRevision)
      expect(store.saveStatus).toBe('conflict')
      expect(store.isDirty).toBe(true)
      expect(store.quiz.title).toBe('Мой черновик')
      expect(store.questionImageUrl(0)).toBe(IMAGE.url)
      expect(get).toHaveBeenCalledTimes(1)
    } finally {
      get.mockRestore()
      update.mockRestore()
    }
  })
})

describe('useQuizEditorStore: картинки', () => {
  it('setQuestionImage ставит imageId и даёт превью, null убирает картинку', () => {
    store.setQuestionImage(0, IMAGE)
    expect(store.quiz.questions[0]?.imageId).toBe(IMAGE.id)
    expect(store.questionImageUrl(0)).toBe(IMAGE.url)
    expect(store.isDirty).toBe(true)

    store.setQuestionImage(0, null)
    expect(store.quiz.questions[0]?.imageId).toBeNull()
    expect(store.questionImageUrl(0)).toBeNull()
  })

  it('setOptionImage ставит и убирает картинку варианта', () => {
    store.setOptionImage(0, 1, OPTION_IMAGE)
    expect(store.quiz.questions[0]?.options[1]?.imageId).toBe(OPTION_IMAGE.id)
    expect(store.optionImageUrl(0, 1)).toBe(OPTION_IMAGE.url)

    store.setOptionImage(0, 1, null)
    expect(store.quiz.questions[0]?.options[1]?.imageId).toBeNull()
    expect(store.optionImageUrl(0, 1)).toBeNull()
  })

  it('addOption добавляет вариант без картинки', () => {
    store.addOption(0)
    expect(store.quiz.questions[0]?.options.at(-1)).toEqual({ text: '', imageId: null, isCorrect: false })
  })

  it('сохранение отправляет imageId, но не imageUrl', async () => {
    const create = vi.spyOn(quizApi, 'create').mockImplementation(async (input) => ({
      quiz: {
        ...input,
        id: QUIZ_ID,
        shareToken: SHARE_TOKEN,
        joinCode: '1234',
        questions: input.questions.map((question) => ({
          ...question,
          imageUrl: question.imageId === null ? null : IMAGE.url,
          options: question.options.map((option) => ({ ...option, imageUrl: option.imageId === null ? null : OPTION_IMAGE.url })),
        })),
      },
    }))
    fillTexts()
    store.setQuestionImage(0, IMAGE)
    store.setOptionImage(0, 2, OPTION_IMAGE)
    store.quiz.questions[0]!.options[2]!.text = ''

    expect(await store.save()).toBe(true)

    const input = create.mock.calls[0]?.[0]
    expect(input?.questions[0]?.imageId).toBe(IMAGE.id)
    expect(input?.questions[0]?.options[2]).toEqual({ text: '', isCorrect: false, imageId: OPTION_IMAGE.id })
    expect(JSON.stringify(input)).not.toContain('imageUrl')
    expect(store.isDirty).toBe(false)
  })

  it('load берёт превью из ответа, в quiz imageUrl не попадает', async () => {
    vi.spyOn(quizApi, 'get').mockResolvedValue({
      quiz: {
        id: QUIZ_ID,
        shareToken: SHARE_TOKEN,
        joinCode: '1234',
        title: 'Животные',
        showAnswers: true,
        gradingScale: null,
        customGradingScale: null,
        introTheme: 'nataskium-night' as const,
        group: 'other',
        timer: { mode: 'none' },
        questions: [
          {
            text: 'Где кошка?',
            imageId: IMAGE.id,
            imageUrl: IMAGE.url,
            options: [
              { text: '', isCorrect: true, imageId: OPTION_IMAGE.id, imageUrl: OPTION_IMAGE.url },
              { text: 'Собака', isCorrect: false, imageId: null, imageUrl: null },
            ],
          },
        ],
      },
    })

    await store.load(QUIZ_ID)

    expect(store.questionImageUrl(0)).toBe(IMAGE.url)
    expect(store.optionImageUrl(0, 0)).toBe(OPTION_IMAGE.url)
    expect(store.optionImageUrl(0, 1)).toBeNull()
    expect(JSON.stringify(store.quiz)).not.toContain('imageUrl')
    expect(store.isDirty).toBe(false)
  })

  it('вариант без текста и без картинки не уходит на сервер', async () => {
    const create = vi.spyOn(quizApi, 'create')
    fillTexts()
    store.quiz.questions[0]!.options[1]!.text = ''

    expect(await store.save()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(store.fieldErrors['questions.0.options.1.text']).toBe('Text or image is required')
  })

  it('400 «Unknown image» при сохранении — saveStatus imageUnavailable', async () => {
    vi.spyOn(quizApi, 'create').mockRejectedValue(new ApiError(400, [], null, 'Unknown image'))
    fillTexts()
    store.setQuestionImage(0, IMAGE)

    expect(await store.save()).toBe(false)
    expect(store.saveStatus).toBe('imageUnavailable')
  })

  it('reset убирает превью', () => {
    store.setQuestionImage(0, IMAGE)
    store.reset()
    expect(store.questionImageUrl(0)).toBeNull()
  })
})

describe('useQuizEditorStore: исходные файлы картинок', () => {
  const SOURCE = new File([new Uint8Array(3)], 'qa-question.png', { type: 'image/png' })
  const OPTION_SOURCE = new File([new Uint8Array(3)], 'qa-option.jpg', { type: 'image/jpeg' })
  // happy-dom File Vue оборачивает в reactive (в браузере — нет): сравниваем исходный объект
  const raw = (file: File | null) => (file === null ? null : toRaw(file))

  it('картинка с исходным файлом: его можно получить для повторной обрезки', () => {
    store.setQuestionImage(0, IMAGE, SOURCE)
    store.setOptionImage(0, 1, OPTION_IMAGE, OPTION_SOURCE)

    expect(raw(store.questionImageSource(0))).toBe(SOURCE)
    expect(raw(store.optionImageSource(0, 1))).toBe(OPTION_SOURCE)
    expect(store.optionImageSource(0, 0)).toBeNull()
  })

  it('без исходного файла (или картинку убрали) — null', () => {
    store.setQuestionImage(0, IMAGE)
    expect(store.questionImageSource(0)).toBeNull()

    store.setOptionImage(0, 1, OPTION_IMAGE, OPTION_SOURCE)
    store.setOptionImage(0, 1, null)
    expect(store.optionImageSource(0, 1)).toBeNull()
  })

  it('файл привязан к imageId, а не к месту: после удаления варианта он не достаётся соседу', () => {
    store.setOptionImage(0, 2, OPTION_IMAGE, OPTION_SOURCE)
    store.removeOption(0, 1)
    expect(store.optionImageSource(0, 1)).not.toBeNull()
    expect(raw(store.optionImageSource(0, 1))).toBe(OPTION_SOURCE)
    expect(store.optionImageSource(0, 2)).toBeNull()
  })

  it('исходный файл не уходит на сервер', async () => {
    const create = vi.spyOn(quizApi, 'create').mockImplementation(async (input) => ({
      quiz: { ...input, id: QUIZ_ID, shareToken: SHARE_TOKEN, joinCode: '1234', questions: input.questions.map((question) => ({ ...question, imageUrl: null, options: question.options.map((option) => ({ ...option, imageUrl: null })) })) },
    }))
    fillTexts()
    store.setQuestionImage(0, IMAGE, SOURCE)

    expect(await store.save()).toBe(true)
    expect(JSON.stringify(create.mock.calls[0]?.[0])).not.toContain('qa-question')
  })

  it('reset забывает исходные файлы', () => {
    store.setQuestionImage(0, IMAGE, SOURCE)
    store.reset()
    store.setQuestionImage(0, IMAGE)
    expect(store.questionImageSource(0)).toBeNull()
  })

  it('двойной клик save не создаёт дубликат, а reset во время save игнорирует поздний ответ', async () => {
    let resolveCreate!: (value: { quiz: ReturnType<typeof Object.assign> }) => void
    const create = vi.spyOn(quizApi, 'create').mockReturnValue(new Promise((resolve) => { resolveCreate = resolve }) as never)
    fillTexts()

    const first = store.save()
    const second = store.save()
    expect(await second).toBe(false)
    expect(create).toHaveBeenCalledTimes(1)

    store.reset()
    resolveCreate({
      quiz: { ...store.quiz, id: QUIZ_ID, shareToken: SHARE_TOKEN, joinCode: '1234', questions: [] },
    })
    expect(await first).toBe(false)
    expect(store.id).toBeNull()
    expect(store.saveStatus).toBe('idle')
  })
})

describe('useQuizEditorStore: AI-генерация', () => {
  const GENERATED_QUESTIONS = [
    {
      text: 'Вопрос 1',
      imageId: null,
      options: [
        { text: 'Да', isCorrect: true, imageId: null },
        { text: 'Нет', isCorrect: false, imageId: null },
      ],
    },
    {
      text: 'Вопрос 2',
      imageId: null,
      options: [
        { text: 'А', isCorrect: true, imageId: null },
        { text: 'Б', isCorrect: false, imageId: null },
      ],
    },
  ]

  it('applyGeneratedDraft сбрасывает старое состояние, заполняет черновик и помечает isDirty', () => {
    const store = useQuizEditorStore()
    store.applyGeneratedDraft({
      title: 'Фотосинтез',
      showAnswers: false,
      gradingScale: 'five',
      timer: { mode: 'stopwatch' },
      introTheme: 'nataskium-day',
      questions: GENERATED_QUESTIONS,
    })

    expect(store.id).toBeNull()
    expect(store.quiz.title).toBe('Фотосинтез')
    expect(store.quiz.group).toBe('other')
    expect(store.quiz.showAnswers).toBe(false)
    expect(store.quiz.gradingScale).toBe('five')
    expect(store.quiz.timer).toEqual({ mode: 'stopwatch' })
    expect(store.quiz.introTheme).toBe('nataskium-day')
    expect(store.quiz.questions).toHaveLength(2)
    expect(store.isDirty).toBe(true)
  })

  it('applyInlineGenerated заменяет единственный пустой стартовый вопрос и заполняет пустой заголовок', () => {
    const store = useQuizEditorStore()
    const result = store.applyInlineGenerated({ title: 'Фотосинтез', questions: GENERATED_QUESTIONS })

    expect(result.added).toBe(2)
    expect(store.quiz.title).toBe('Фотосинтез')
    expect(store.quiz.questions).toHaveLength(2)
    expect(store.expandedIndex).toBe(0)
  })

  it('applyInlineGenerated дописывает вопросы к существующим, не перезаписывая заголовок', () => {
    const store = useQuizEditorStore()
    store.quiz.title = 'Моя тема'
    store.quiz.questions[0]!.text = 'Мой вопрос'

    const result = store.applyInlineGenerated({ title: 'Чужая тема', questions: GENERATED_QUESTIONS })

    expect(result.added).toBe(2)
    expect(store.quiz.title).toBe('Моя тема')
    expect(store.quiz.questions).toHaveLength(3)
    expect(store.expandedIndex).toBe(1)
  })
})
