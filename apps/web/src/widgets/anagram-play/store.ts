import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { anagramPlayApi, type PlayAnagramFinishResponse, type PlayAnagramItem } from '@/entities/anagram'
import { usePlaySession } from '@/features/play-core'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import type { AnagramReview, StepFeedback } from './types'

type AnagramPhase = 'play' | 'result'

export const useAnagramPlayStore = defineStore('anagram-play', () => {
  const items = ref<PlayAnagramItem[]>([])
  const questionOrder = ref<number[]>([])
  const currentIndex = ref(0)
  // slots[slotIndex] — индекс буквы в текущем items[currentIndex].letters; null — пустой слот
  const slots = ref<(number | null)[]>([])
  // Собранные ответы по каждому слову (для отправки в finish)
  const answers = ref<(string | null)[]>([])
  const feedback = ref<StepFeedback | null>(null)
  const phase = ref<AnagramPhase>('play')
  const review = ref<AnagramReview | null>(null)

  const session = usePlaySession({
    type: 'anagram',
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      items.value = []
      questionOrder.value = []
      currentIndex.value = 0
      slots.value = []
      answers.value = []
      feedback.value = null
      phase.value = 'play'
      review.value = null
    },
    apply: (response) => {
      questionOrder.value = buildQuestionOrder(response.items.length, Boolean(response.shuffleQuestions))
      items.value = mapOriginalToDisplay(response.items, questionOrder.value)
      answers.value = response.items.map(() => null)
      initSlotsFor(0)
      return response
    },
    finish: (source, version) =>
      anagramPlayApi.finish(source, {
        version,
        answers: mapAnswersToOriginal(answers.value, questionOrder.value, null),
      }),
    showResult: (response: PlayAnagramFinishResponse) => {
      review.value = response.review ? mapOriginalToDisplay(response.review, questionOrder.value) : null
      phase.value = 'result'
    },
  })

  const totalCount = computed(() => items.value.length)
  const currentItem = computed<PlayAnagramItem | null>(() => items.value[currentIndex.value] ?? null)
  const currentLetters = computed(() => currentItem.value?.letters ?? [])
  const pool = computed(() =>
    currentLetters.value.map((_, index) => index).filter((index) => !slots.value.includes(index)),
  )
  const isWordComplete = computed(() => slots.value.length > 0 && slots.value.every((idx) => idx !== null))
  const isStepChecked = computed(() => feedback.value !== null)
  const isLastWord = computed(() => currentIndex.value >= totalCount.value - 1)
  const isLocked = computed(() => !session.isIdle.value)
  const isBoardLocked = computed(() => isLocked.value || isStepChecked.value)
  const canSubmitStep = computed(() => isWordComplete.value && !isBoardLocked.value)

  function currentAssembledWord(): string {
    return slots.value.map((letterIndex) => (letterIndex === null ? '' : (currentLetters.value[letterIndex] ?? ''))).join('')
  }

  function initSlotsFor(index: number): void {
    const item = items.value[index]
    slots.value = item ? item.letters.map(() => null) : []
    feedback.value = null
  }

  function placeLetterInFirstEmpty(letterIndex: number): boolean {
    if (isBoardLocked.value || currentLetters.value[letterIndex] === undefined) return false
    if (slots.value.includes(letterIndex)) return false
    const emptyIndex = slots.value.indexOf(null)
    if (emptyIndex === -1) return false
    const next = [...slots.value]
    next[emptyIndex] = letterIndex
    slots.value = next
    return true
  }

  function placeLetterAt(letterIndex: number, slotIndex: number): boolean {
    if (isBoardLocked.value || currentLetters.value[letterIndex] === undefined) return false
    if (slotIndex < 0 || slotIndex >= slots.value.length) return false
    const fromSlot = slots.value.indexOf(letterIndex)
    if (fromSlot === slotIndex) return false
    const next = [...slots.value]
    const displaced = next[slotIndex] ?? null
    if (fromSlot !== -1) {
      next[fromSlot] = displaced
    }
    next[slotIndex] = letterIndex
    slots.value = next
    return true
  }

  function removeFromSlot(slotIndex: number): boolean {
    if (isBoardLocked.value) return false
    if (slots.value[slotIndex] === null || slots.value[slotIndex] === undefined) return false
    const next = [...slots.value]
    next[slotIndex] = null
    slots.value = next
    return true
  }

  function removeLastLetter(): boolean {
    if (isBoardLocked.value) return false
    for (let i = slots.value.length - 1; i >= 0; i--) {
      if (slots.value[i] !== null) return removeFromSlot(i)
    }
    return false
  }

  function clearWord(): void {
    if (isBoardLocked.value) return
    slots.value = slots.value.map(() => null)
  }

  async function nextWord(): Promise<void> {
    if (isLastWord.value) return session.finish()
    currentIndex.value += 1
    initSlotsFor(currentIndex.value)
  }

  async function submitStep(): Promise<StepFeedback | null> {
    if (!canSubmitStep.value) return null
    const word = currentAssembledWord()
    const index = currentIndex.value
    answers.value[index] = word

    if (!session.store.showAnswers.value) {
      await nextWord()
      return null
    }

    let stepResult: StepFeedback | null = null
    await session.check(
      (source, version) =>
        anagramPlayApi.check(source, {
          version,
          index: questionOrder.value[index] ?? index,
          answer: word,
        }),
      (response) => {
        feedback.value = response
        stepResult = response
      },
    )
    return stepResult
  }

  async function advance(): Promise<void> {
    if (!isLocked.value && isStepChecked.value) await nextWord()
  }

  return {
    ...session.store,
    items, currentIndex, slots, answers, feedback, phase, review,
    totalCount, currentItem, currentLetters, pool, isWordComplete, isStepChecked, isLastWord, isLocked, isBoardLocked, canSubmitStep,
    placeLetterInFirstEmpty, placeLetterAt, removeFromSlot, removeLastLetter, clearWord, submitStep, advance, load: session.start,
  }
})
