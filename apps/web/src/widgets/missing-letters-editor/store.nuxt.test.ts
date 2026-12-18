import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { missingLettersApi, type MissingLettersInput, type MissingLettersResponse } from '@/entities/missing-letters'
import { useAuthStore } from '@/features/auth'
import { useMissingLettersEditorStore } from './store'

const TEACHER = { id: 'teacher-1', email: 't@example.com', displayName: 'Учитель', hasPassword: true, hasGoogle: false }

function savedResponse(input: MissingLettersInput): MissingLettersResponse {
  return {
    ...input,
    id: '11111111-1111-4111-8111-111111111111',
    shareToken: 'a'.repeat(22),
    joinCode: '4321',
    content:
      input.content.format === 'words'
        ? {
            format: 'words',
            answerMode: input.content.answerMode,
            items: input.content.items.map((item) => ({ ...item, imageUrl: null })),
          }
        : input.content,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
  }
}

describe('useMissingLettersEditorStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.restoreAllMocks()
    useAuthStore().setSession({ accessToken: 'token-1', teacher: TEACHER })
  })

  it('сохраняет черновики обоих форматов при переключении words ↔ text и сбрасывает shuffleQuestions для text', () => {
    const store = useMissingLettersEditorStore()
    store.activity.shuffleQuestions = true
    store.setWordText(0, 'молоко')
    store.setWordGaps(0, [{ start: 1, end: 2, distractors: [] }])

    store.setFormat('text')
    expect(store.format).toBe('text')
    expect(store.activity.shuffleQuestions).toBe(false)

    store.setTextBody('На опушке росла берёза.')
    store.setTextGaps([
      { start: 3, end: 4, distractors: [] },
      { start: 17, end: 18, distractors: [] },
    ])

    store.setFormat('words')
    expect(store.activity.content.format).toBe('words')
    if (store.activity.content.format === 'words') {
      expect(store.activity.content.items[0]?.word).toBe('молоко')
      expect(store.activity.content.items[0]?.gaps[0]?.distractors.length).toBeGreaterThanOrEqual(1)
    }
  })

  it('сохраняет и восстанавливает дистракторы при переключении choices ↔ keyboard', () => {
    const store = useMissingLettersEditorStore()
    store.setWordText(0, 'молоко')
    store.setWordGaps(0, [{ start: 1, end: 2, distractors: ['а', 'у'] }])

    store.setAnswerMode('keyboard')
    expect(store.answerMode).toBe('keyboard')
    if (store.activity.content.format === 'words') {
      expect(store.activity.content.items[0]?.gaps[0]?.distractors).toEqual([])
    }

    store.setAnswerMode('choices')
    if (store.activity.content.format === 'words') {
      expect(store.activity.content.items[0]?.gaps[0]?.distractors).toEqual(['а', 'у'])
    }
  })

  it('приводит inline-генерацию к текущему answerMode и успешно сохраняет задание', async () => {
    const store = useMissingLettersEditorStore()
    store.setAnswerMode('keyboard')
    store.applyInlineGenerated({
      title: 'Словарные слова',
      content: {
        format: 'words',
        answerMode: 'choices',
        items: [
          { word: 'молоко', hint: '', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'е'] }] },
          { word: 'корова', hint: '', imageId: null, gaps: [{ start: 1, end: 2, distractors: ['а', 'о'] }] },
        ],
      },
    })

    const createSpy = vi
      .spyOn(missingLettersApi, 'create')
      .mockImplementation(async (input) => savedResponse(input))

    expect(await store.save()).toBe(true)
    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(store.saveStatus).toBe('saved')
    expect(store.isDirty).toBe(false)
    if (store.activity.content.format === 'words') {
      expect(store.activity.content.items[0]?.gaps[0]?.distractors).toEqual([])
    }
  })
})
