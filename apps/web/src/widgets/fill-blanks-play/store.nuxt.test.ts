import type { QuizTimer } from '@nataskium/shared/schemas'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fillBlanksPlayApi } from '@/entities/fill-blanks'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import { useFillBlanksPlayStore } from './store'

vi.mock('@/entities/quiz', () => ({ playApi: { get: vi.fn() } }))
vi.mock('@/entities/fill-blanks', () => ({ fillBlanksPlayApi: { finish: vi.fn() } }))

const get = vi.mocked(playApi.get)
const finish = vi.mocked(fillBlanksPlayApi.finish)

const TOKEN = 'abcdefghijklmnopqrstuv'
const SOURCE = { kind: 'share', token: TOKEN } as const
const RESULT = { percent: 100, grade: '5', correctCount: 3, partialCount: 0, totalCount: 3 }

function fillBlanks(timer: QuizTimer = { mode: 'none' }) {
  return {
    type: 'fillblanks' as const,
    title: 'Домашние дела',
    showAnswers: true,
    version: 'v1',
    introTheme: 'nataskium-night' as const,
    timer,
    segments: ['Покорми ', ', полей ', ' и пропылесось ', '.'],
    words: ['ковёр', 'цветы', 'кота'],
  }
}

let store: ReturnType<typeof useFillBlanksPlayStore>

async function startWith(response = fillBlanks()): Promise<void> {
  await store.load(SOURCE, response)
}

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  store = useFillBlanksPlayStore()
})

describe('useFillBlanksPlayStore: загрузка', () => {
  it('initial из PlayPage (плоский DTO): без второго запроса, сегменты сохранены, все слова в банке', async () => {
    await startWith()

    expect(get).not.toHaveBeenCalled()
    expect(store.status).toBe('ready')
    expect(store.title).toBe('Домашние дела')
    expect(store.segments).toEqual(['Покорми ', ', полей ', ' и пропылесось ', '.'])
    expect(store.words).toEqual(['ковёр', 'цветы', 'кота'])
    expect(store.pool).toEqual([0, 1, 2])
    expect(store.placements).toEqual([null, null, null])
    expect(store.startedAt).not.toBeNull()
  })

  it('без initial — загружает сам', async () => {
    get.mockResolvedValue(fillBlanks())
    await store.load(SOURCE)

    expect(get).toHaveBeenCalledWith(SOURCE)
    expect(store.words).toEqual(['ковёр', 'цветы', 'кота'])
  })

  it('невалидный токен — «не найдено» без запроса', async () => {
    await store.load({ kind: 'share', token: '../auth/me' })

    expect(store.status).toBe('notFound')
    expect(get).not.toHaveBeenCalled()
  })

  it('по ссылке оказалась викторина — «не найдено»', async () => {
    get.mockResolvedValue({
      type: 'quiz',
      quiz: {
        title: 'Q',
        showAnswers: false,
        timer: { mode: 'none' },
        version: 'v1',
        introTheme: 'nataskium-night' as const,
        questions: [],
      },
    })
    await store.load(SOURCE)

    expect(store.status).toBe('notFound')
  })

  it('404 — «не найдено», сетевая ошибка — «повторить», повтор грузит заново', async () => {
    get.mockRejectedValueOnce(new ApiError(404))
    await store.load(SOURCE)
    expect(store.status).toBe('notFound')

    get.mockRejectedValueOnce(new Error('network'))
    await store.load(SOURCE)
    expect(store.status).toBe('failed')

    get.mockResolvedValueOnce(fillBlanks())
    await store.retry()
    expect(store.status).toBe('ready')
    expect(get).toHaveBeenCalledTimes(3)
  })
})

describe('useFillBlanksPlayStore: постановка слов', () => {
  beforeEach(() => startWith())

  it('слово ставится в пропуск и уходит из банка', () => {
    expect(store.placeWord(2, 0)).toEqual({ replaced: null })

    expect(store.placements).toEqual([2, null, null])
    expect(store.pool).toEqual([0, 1])
    expect(store.blankOf(2)).toBe(0)
    expect(store.placedCount).toBe(1)
  })

  it('в занятый пропуск — замена: старое слово возвращается в банк, обмена нет', () => {
    store.placeWord(2, 0)
    expect(store.placeWord(0, 0)).toEqual({ replaced: 2 })

    expect(store.placements).toEqual([0, null, null])
    expect(store.pool).toEqual([1, 2])
  })

  it('moveBlankWord переносит слово из одного пропуска в другой и заменяет стоящее там слово', () => {
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    expect(store.moveBlankWord(0, 1)).toEqual({ replaced: 1 })

    expect(store.placements).toEqual([null, 2, null])
    expect(store.pool).toEqual([0, 1])
    expect(store.moveBlankWord(0, 2)).toBeNull()
  })

  it('одно слово никогда не стоит в двух пропусках', () => {
    store.placeWord(2, 0)
    store.placeWord(2, 1)
    store.placeWord(2, 2)

    expect(store.placements.filter((word) => word === 2)).toHaveLength(1)
    expect(store.placements).toEqual([null, null, 2])
  })

  it('в тот же пропуск — ничего не меняется', () => {
    store.placeWord(2, 0)
    expect(store.placeWord(2, 0)).toBeNull()
    expect(store.placements).toEqual([2, null, null])
  })

  it('returnBlankWord возвращает слово в банк', () => {
    store.placeWord(2, 0)
    expect(store.returnBlankWord(0)).toBe(2)

    expect(store.placements).toEqual([null, null, null])
    expect(store.pool).toEqual([0, 1, 2])
    expect(store.returnBlankWord(0)).toBeNull()
  })

  it('несуществующие индексы игнорируются', () => {
    expect(store.placeWord(5, 0)).toBeNull()
    expect(store.placeWord(0, 7)).toBeNull()
    expect(store.placeWord(0, -1)).toBeNull()
    expect(store.placements).toEqual([null, null, null])
  })
})

describe('useFillBlanksPlayStore: выбор тапом', () => {
  beforeEach(() => startWith())

  it('тап выбирает слово, повторный тап снимает выбор', () => {
    store.pickWord(1)
    expect(store.picked).toBe(1)
    store.pickWord(1)
    expect(store.picked).toBeNull()
  })

  it('тап по другому слову переключает выбор, clearPick снимает его', () => {
    store.pickWord(1)
    store.pickWord(2)
    expect(store.picked).toBe(2)
    store.clearPick()
    expect(store.picked).toBeNull()
  })

  it('постановка снимает выбор', () => {
    store.pickWord(1)
    store.placeWord(1, 2)
    expect(store.picked).toBeNull()
  })

  it('возврат выбранного поставленного слова снимает выбор', () => {
    store.placeWord(1, 2)
    store.pickWord(1)
    store.returnBlankWord(2)
    expect(store.picked).toBeNull()
  })
})

describe('useFillBlanksPlayStore: проверка', () => {
  beforeEach(() => startWith())

  it('«Проверить» доступна только когда заполнены все пропуски', () => {
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    expect(store.isComplete).toBe(false)
    expect(store.canCheck).toBe(false)

    store.placeWord(0, 2)
    expect(store.isComplete).toBe(true)
    expect(store.canCheck).toBe(true)
  })

  it('check без полного набора не шлёт запрос', async () => {
    store.placeWord(2, 0)
    await store.check()
    expect(finish).not.toHaveBeenCalled()
  })

  it('check шлёт тексты слов по индексу пропуска, итог и review сохраняются, расстановка остаётся', async () => {
    const review = { blanks: ['кота', 'цветы', 'ковёр'], results: [true, true, true] }
    finish.mockResolvedValue({ result: RESULT, review })
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)

    await store.check()

    expect(finish).toHaveBeenCalledWith(SOURCE, { version: 'v1', answers: ['кота', 'цветы', 'ковёр'] })
    expect(store.phase).toBe('result')
    expect(store.result).toEqual(RESULT)
    expect(store.review).toEqual(review)
    expect(store.placements).toEqual([2, 1, 0])
  })

  it('без showAnswers review нет', async () => {
    finish.mockResolvedValue({ result: RESULT })
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    await store.check()

    expect(store.review).toBeNull()
  })

  it('после проверки расстановка заблокирована', async () => {
    finish.mockResolvedValue({ result: RESULT })
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    await store.check()

    expect(store.returnBlankWord(0)).toBeNull()
    store.pickWord(0)
    expect(store.picked).toBeNull()
  })

  it('409 — «задание изменено»; перезапуск грузит заново', async () => {
    finish.mockRejectedValue(new ApiError(409))
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    await store.check()
    expect(store.status).toBe('changed')

    get.mockResolvedValue(fillBlanks())
    await store.load()
    expect(get).toHaveBeenCalledWith(SOURCE)
    expect(store.status).toBe('ready')
    expect(store.placements).toEqual([null, null, null])
  })

  it('сетевая ошибка проверки — «повторить» повторяет тот же ответ', async () => {
    finish.mockRejectedValueOnce(new Error('network'))
    finish.mockResolvedValueOnce({ result: RESULT })
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    await store.check()
    expect(store.status).toBe('failed')

    await store.retry()
    expect(finish).toHaveBeenCalledTimes(2)
    expect(finish.mock.calls[1]?.[1]).toEqual({ version: 'v1', answers: ['кота', 'цветы', 'ковёр'] })
    expect(store.phase).toBe('result')
  })

  it('«Пройти ещё раз» — новый GET и чистое состояние', async () => {
    finish.mockResolvedValue({ result: RESULT })
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    await store.check()

    get.mockResolvedValue(fillBlanks())
    await store.load()

    expect(get).toHaveBeenCalledTimes(1)
    expect(store.phase).toBe('play')
    expect(store.result).toBeNull()
    expect(store.review).toBeNull()
    expect(store.pool).toEqual([0, 1, 2])
  })

  it('dispose во время запроса сбрасывает busy в false', () => {
    finish.mockReturnValue(new Promise(() => {}))
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    void store.check()
    expect(store.busy).toBe(true)

    store.dispose()
    expect(store.busy).toBe(false)
    expect(store.status).toBe('loading')
  })
})

describe('useFillBlanksPlayStore: истечение времени', () => {
  beforeEach(() => startWith(fillBlanks({ mode: 'limit', seconds: 60 })))

  it('пустые пропуски уходят как null, выбор снимается', async () => {
    finish.mockResolvedValue({ result: { ...RESULT, percent: 33, correctCount: 1 } })
    store.placeWord(2, 0)
    store.pickWord(1)

    await store.expire()

    expect(finish).toHaveBeenCalledWith(SOURCE, { version: 'v1', answers: ['кота', null, null] })
    expect(store.timedOut).toBe(true)
    expect(store.picked).toBeNull()
    expect(store.phase).toBe('result')
  })

  it('после истечения ставить слова нельзя', () => {
    finish.mockImplementation(() => new Promise(() => {}))
    void store.expire()

    expect(store.placeWord(0, 0)).toBeNull()
    expect(store.canCheck).toBe(false)
  })

  it('«Проверить» уже отправлено — истечение не шлёт второй запрос и не ставит «Время вышло»', async () => {
    let resolve: (value: { result: typeof RESULT }) => void = () => {}
    finish.mockImplementation(() => new Promise((done) => { resolve = done }))
    store.placeWord(2, 0)
    store.placeWord(1, 1)
    store.placeWord(0, 2)
    const checking = store.check()

    await store.expire()
    resolve({ result: RESULT })
    await checking

    expect(finish).toHaveBeenCalledTimes(1)
    expect(store.timedOut).toBe(false)
    expect(store.phase).toBe('result')
  })

  it('повторное истечение — один запрос', async () => {
    finish.mockResolvedValue({ result: RESULT })
    await store.expire()
    await store.expire()

    expect(finish).toHaveBeenCalledTimes(1)
  })
})

describe('useFillBlanksPlayStore: пауза «Как играть»', () => {
  it('ушли со страницы, не закрыв окно: в следующей игре отсчёт запускается после вылета', async () => {
    await startWith(fillBlanks({ mode: 'limit', seconds: 60 }))
    store.pauseClock()
    store.dispose()

    await startWith(fillBlanks({ mode: 'limit', seconds: 60 }))
    store.holdClock()
    store.restartClock()
    expect(store.startedAt).not.toBeNull()
  })
})
