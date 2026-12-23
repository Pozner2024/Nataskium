import type { MissingLettersAnswerMode, MissingLettersFormat } from '@nataskium/shared/schemas'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  missingLettersPlayApi,
  type PlayMissingLettersFinishResponse,
  type PlayMissingLettersWordItem,
} from '@/entities/missing-letters'
import { usePlaySession, usePlaySteps } from '@/features/play-core'
import { buildQuestionOrder, mapOriginalToDisplay } from '@/features/play-session'
import type { MissingLettersPlayPhase, WordCheckState, WordReviewItem } from './types'

type FlatReview = NonNullable<PlayMissingLettersFinishResponse['review']>

export const CORRECT_ADVANCE_MS = 1150
export const SILENT_ADVANCE_MS = 350
export const RESUME_ADVANCE_MS = 450

export const useMissingLettersPlayStore = defineStore('missing-letters-play', () => {
  const format = ref<MissingLettersFormat>('words')
  const answerMode = ref<MissingLettersAnswerMode>('choices')

  // Состояние формата «Список слов»
  const originalWords = ref<PlayMissingLettersWordItem[]>([])
  const words = ref<PlayMissingLettersWordItem[]>([])
  const wordOrder = ref<number[]>([])
  const wordAnswers = ref<string[][]>([])
  const wordChecked = ref<(WordCheckState | null)[]>([])

  // Состояние формата «Связный текст»
  const textSegments = ref<string[]>([])
  const textChoices = ref<string[][] | null>(null)
  const textAnswers = ref<string[]>([])

  const phase = ref<MissingLettersPlayPhase>('playing')
  const wordReview = ref<WordReviewItem[] | null>(null)
  const textReview = ref<FlatReview | null>(null)

  const steps = usePlaySteps({
    count: () => words.value.length,
    isIdle: () => session.isIdle.value,
    finish: () => session.finish(),
    resumeDelayMs: RESUME_ADVANCE_MS,
  })

  const session = usePlaySession({
    type: 'missingletters',
    steps,
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      format.value = 'words'
      answerMode.value = 'choices'
      originalWords.value = []
      words.value = []
      wordOrder.value = []
      wordAnswers.value = []
      wordChecked.value = []
      textSegments.value = []
      textChoices.value = null
      textAnswers.value = []
      phase.value = 'playing'
      wordReview.value = null
      textReview.value = null
    },
    apply: (response) => {
      const { content } = response
      answerMode.value = response.answerMode
      format.value = content.format
      if (content.format === 'words') {
        originalWords.value = content.items
        wordOrder.value = buildQuestionOrder(content.items.length, Boolean(response.shuffleQuestions))
        words.value = mapOriginalToDisplay(content.items, wordOrder.value)
        wordAnswers.value = words.value.map((item) => Array.from({ length: item.segments.length - 1 }, () => ''))
        wordChecked.value = words.value.map(() => null)
      } else {
        textSegments.value = content.segments
        textChoices.value = content.choices ?? null
        textAnswers.value = Array.from({ length: content.segments.length - 1 }, () => '')
      }
      return response
    },
    finish: (source, version) =>
      missingLettersPlayApi.finish(source, { version, answers: buildServerAnswers() }),
    showResult: ({ review }: PlayMissingLettersFinishResponse) => {
      if (review && format.value === 'words') wordReview.value = buildWordReview(review)
      if (review && format.value === 'text') textReview.value = review
      phase.value = 'result'
    },
  })
  const { current, viewing } = steps

  const currentWord = computed(() => words.value[viewing.value] ?? null)
  const currentWordAnswers = computed(() => wordAnswers.value[viewing.value] ?? [])
  const currentCheckState = computed(() => wordChecked.value[viewing.value] ?? null)
  const canActOnWord = computed(() => format.value === 'words' && steps.canAct.value)
  const canAnswerCurrentWord = computed(() => canActOnWord.value && currentCheckState.value === null)
  const canAdvanceWord = computed(() => canActOnWord.value && currentCheckState.value !== null)
  const canAnswerText = computed(() => format.value === 'text' && session.isIdle.value)

  const filledTextGapsCount = computed(() => textAnswers.value.filter((item) => item.trim().length > 0).length)
  const totalTextGapsCount = computed(() => Math.max(0, textSegments.value.length - 1))

  function setWordGapAnswer(gapIndex: number, value: string): void {
    if (!canAnswerCurrentWord.value) return
    const list = wordAnswers.value[current.value]
    if (!list || gapIndex < 0 || gapIndex >= list.length) return
    list[gapIndex] = value
  }

  function setTextGapAnswer(gapIndex: number, value: string): void {
    if (!canAnswerText.value) return
    if (gapIndex < 0 || gapIndex >= textAnswers.value.length) return
    textAnswers.value[gapIndex] = value
  }

  function buildServerAnswers(): (string | null)[] {
    if (format.value === 'text') {
      return textAnswers.value.map((value) => {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      })
    }

    const byOriginalIndex: (string | null)[][] = originalWords.value.map((item) =>
      Array.from({ length: item.segments.length - 1 }, () => null),
    )

    wordOrder.value.forEach((originalIndex, displayIndex) => {
      const answers = wordAnswers.value[displayIndex] ?? []
      byOriginalIndex[originalIndex] = answers.map((value) => {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      })
    })

    return byOriginalIndex.flat()
  }

  function buildWordReview(flat: FlatReview): WordReviewItem[] {
    const byOriginal: { results: boolean[]; correctAnswers: string[] }[] = []
    let cursor = 0
    for (const item of originalWords.value) {
      const gapCount = item.segments.length - 1
      byOriginal.push({
        results: flat.results.slice(cursor, cursor + gapCount),
        correctAnswers: flat.correctAnswers.slice(cursor, cursor + gapCount),
      })
      cursor += gapCount
    }

    return wordOrder.value.map((originalIndex, displayIndex) => {
      const displayWord = words.value[displayIndex]!
      const origReview = byOriginal[originalIndex] ?? { results: [], correctAnswers: [] }
      const student = (wordAnswers.value[displayIndex] ?? []).map((value) => {
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : null
      })
      return {
        segments: displayWord.segments,
        hint: displayWord.hint,
        studentAnswers: student,
        results: origReview.results,
        correctAnswers: origReview.correctAnswers,
      }
    })
  }

  async function submitWord(): Promise<void> {
    if (!canAnswerCurrentWord.value) return
    const index = current.value
    const trimmed = (wordAnswers.value[index] ?? []).map((item) => item.trim())
    if (trimmed.some((item) => item.length === 0)) return

    wordAnswers.value[index] = trimmed

    if (!session.store.showAnswers.value) {
      steps.schedule(SILENT_ADVANCE_MS)
      return
    }

    await session.check(
      (source, version) =>
        missingLettersPlayApi.check(source, {
          version,
          itemIndex: wordOrder.value[index] ?? index,
          answers: trimmed,
        }),
      (response) => {
        wordChecked.value[index] = response
        if (response.results.every(Boolean)) steps.schedule(CORRECT_ADVANCE_MS)
      },
    )
  }

  async function advanceWord(): Promise<void> {
    if (canAdvanceWord.value) await steps.next()
  }

  async function submitText(): Promise<void> {
    if (!canAnswerText.value) return
    if (textAnswers.value.some((item) => item.trim().length === 0)) return
    await session.finish()
  }

  return {
    ...session.store,
    format, answerMode, words, wordAnswers, wordChecked, current, viewing, advancing: steps.advancing,
    currentWord, currentWordAnswers, currentCheckState, isLastWord: steps.isLast,
    canAnswerCurrentWord, canAdvanceWord, canPrev: steps.canPrev, canForward: steps.canForward,
    textSegments, textChoices, textAnswers, canAnswerText, filledTextGapsCount, totalTextGapsCount,
    phase, wordReview, textReview,
    start: session.start, setWordGapAnswer, setTextGapAnswer, submitWord, advanceWord, submitText,
    prev: steps.prev, forward: steps.forward,
  }
})
