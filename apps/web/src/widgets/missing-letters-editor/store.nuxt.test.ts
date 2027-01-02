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

  function aiText(): MissingLettersInput['content'] {
    return { format: 'text', answerMode: 'keyboard', text: 'На опушке росла берёза.', gaps: [{ start: 3, end: 4, distractors: [] }] }
  }

  function aiWords(): MissingLettersInput['content'] {
    return {
      format: 'words',
      answerMode: 'keyboard',
      items: [{ word: 'корова', hint: '', imageId: null, gaps: [{ start: 1, end: 2, distractors: [] }] }],
    }
  }

  it('текст от ИИ не стирает слова, введённые после смены формата', () => {
    const store = useMissingLettersEditorStore()
    store.setWordText(0, 'молоко')

    store.applyInlineGenerated({ title: '', content: aiText() })
    expect(store.activity.content).toMatchObject({ format: 'text', text: 'На опушке росла берёза.' })

    store.setFormat('words')
    expect(store.activity.content).toMatchObject({ items: [{ word: 'молоко' }, { word: '' }] })
  })

  it('слова от ИИ не стирают текст и дополняют слова, введённые раньше', () => {
    const store = useMissingLettersEditorStore()
    store.setWordText(0, 'молоко')
    store.setFormat('text')
    store.setTextBody('Мой текст')

    store.applyInlineGenerated({ title: '', content: aiWords() })
    expect(store.activity.content).toMatchObject({ format: 'words', items: [{ word: 'молоко' }, { word: 'корова' }] })

    store.setFormat('text')
    expect(store.activity.content).toMatchObject({ text: 'Мой текст' })
  })

  it('слова от ИИ, пришедшие во время сохранения, не теряются и считаются несохранёнными', async () => {
    const store = useMissingLettersEditorStore()
    store.setAnswerMode('keyboard')
    store.activity.title = 'Слова'
    store.activity.group = 'other'
    for (const [index, word] of ['молоко', 'ворона'].entries()) {
      store.setWordText(index, word)
      store.setWordGaps(index, [{ start: 1, end: 2, distractors: [] }])
    }
    let respond = (): void => undefined
    vi.spyOn(missingLettersApi, 'create').mockImplementation(
      (input) => new Promise((resolve) => (respond = () => resolve(savedResponse(input)))),
    )

    const pending = store.save()
    store.applyInlineGenerated({ title: '', content: aiWords() })
    respond()
    expect(await pending).toBe(true)

    expect(store.activity.content).toMatchObject({ items: [{ word: 'молоко' }, { word: 'ворона' }, { word: 'корова' }] })
    expect(store.isDirty).toBe(true)
  })
})
