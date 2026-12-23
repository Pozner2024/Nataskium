import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crosswordPlayApi, type PlayCrosswordResponse } from '@/entities/crossword'
import { useCrosswordPlayStore } from './store'

// Сетка 3×3:
// 0: К О Т (across, index 0)
// 1: . . О (down at col 2: Т О К, index 1)
// 2: С О К (across, index 2)
const GAME: PlayCrosswordResponse = {
  type: 'crossword',
  title: 'Слова',
  showAnswers: true,
  version: 'v1',
  timer: { mode: 'limit', seconds: 60 },
  introTheme: 'nataskium-night',
  width: 3,
  height: 3,
  words: [
    { number: 1, direction: 'across', row: 0, col: 0, length: 3, clue: 'Питомец' },
    { number: 2, direction: 'down', row: 0, col: 2, length: 3, clue: 'Электричество' },
    { number: 3, direction: 'across', row: 2, col: 0, length: 3, clue: 'Напиток' },
  ],
}

const SOURCE = { kind: 'share', token: 'cwtoken123456789012345' } as const

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-05T10:00:00Z'))
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useCrosswordPlayStore', () => {
  it('на старте ни одно слово не выбрано; повторный клик на пересечении меняет направление', async () => {
    const store = useCrosswordPlayStore()
    await store.load(SOURCE, GAME)

    expect(store.activeWordIndex).toBeNull()
    expect(store.activeWord).toBeNull()

    store.selectCell(0, 2)
    expect(store.activeWordIndex).toBe(0)

    store.selectCell(0, 2)
    expect(store.activeWordIndex).toBe(1)
  })

  it('верное слово фиксирует буквы; неверное стирает незафиксированные, сохраняя пересечения', async () => {
    const store = useCrosswordPlayStore()
    await store.load(SOURCE, GAME)

    const checkSpy = vi.spyOn(crosswordPlayApi, 'check')
    checkSpy.mockResolvedValueOnce({ correct: true })

    store.selectCell(0, 0)
    const okOutcome = await store.typeText('КОТ')
    expect(okOutcome).toBe('correct')
    expect(store.solvedWords[0]).toBe(true)
    expect(store.lockedCells['0,2']).toBe(true)

    vi.advanceTimersByTime(700)
    expect(store.activeWordIndex).toBeNull()

    // Выбираем вертикальное слово (0,2 уже зафиксировано как 'Т') и вводим неверно 'ТИК'
    checkSpy.mockResolvedValueOnce({ correct: false })
    store.selectCell(1, 2)
    const badOutcome = await store.typeText('ИК')
    expect(badOutcome).toBe('wrong')

    vi.advanceTimersByTime(500)
    // Зафиксированная 'Т' осталась, незафиксированные 'И' и 'К' стёрлись
    expect(store.cells['0,2']).toBe('Т')
    expect(store.cells['1,2']).toBe('')
    expect(store.cells['2,2']).toBe('')
  })

  it('pauseClock/resumeClock и dispose работают корректно', async () => {
    const store = useCrosswordPlayStore()
    await store.load(SOURCE, GAME)

    vi.advanceTimersByTime(12_000)
    store.pauseClock()
    expect(store.startedAt).toBeNull()
    expect(store.elapsedSeconds).toBe(12)

    vi.advanceTimersByTime(20_000)
    store.resumeClock()
    expect(store.startedAt).not.toBeNull()
    expect(store.elapsedSeconds).toBeNull()

    store.dispose()
    expect(store.status).toBe('loading')
    expect(store.startedAt).toBeNull()
    expect(store.words).toEqual([])
  })

  it('«Ещё раз»: опоздавшая проверка из прошлой игры не закрывает слово на новом поле', async () => {
    const store = useCrosswordPlayStore()
    await store.load(SOURCE, GAME)
    const late = Promise.withResolvers<{ correct: boolean }>()
    vi.spyOn(crosswordPlayApi, 'check').mockReturnValueOnce(late.promise)
    store.selectCell(0, 0)
    const pending = store.typeText('КОТ')

    store.restart()
    late.resolve({ correct: true })
    await pending

    expect(store.solvedWords).toEqual({})
    expect(store.lockedCells).toEqual({})
    expect(store.isChecking).toBe(false)
  })
})
