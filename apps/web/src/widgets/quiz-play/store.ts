import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { playApi, type PlayQuizResponse } from '@/entities/quiz'
import { usePlaySession, usePlaySteps } from '@/features/play-core'
import { buildQuestionOrder, mapAnswersToOriginal } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import { shuffle } from './shuffle'

type PlayPhase = 'question' | 'feedback' | 'result'

type PlayOption = { text: string; imageUrl: string | null; index: number }
type PlayQuestionView = { text: string; imageUrl: string | null; selectCount: number; options: PlayOption[] }

// Как в «да/нет»: после подсветки ответа следующий вопрос появляется сам, без кнопок «Ответить» и «Дальше»
export const ANSWER_FEEDBACK_MS = 1200
export const ANSWER_ADVANCE_MS = 500

// Правильные ответы появляются в `correct` лишь после check и только у викторины с showAnswers
export const usePlayStore = defineStore('play', () => {
  const questions = ref<PlayQuestionView[]>([])
  const questionOrder = ref<number[]>([])
  const selected = ref<number[]>([])
  // Индекс — номер показанного вопроса, значение — исходные номера отмеченных вариантов
  const answers = ref<number[][]>([])
  const correct = ref<number[]>([])
  // Правильные варианты, уже полученные от сервера через check; null — check не было
  const checked = ref<(number[] | null)[]>([])
  const phase = ref<PlayPhase>('question')
  let random: () => number = Math.random

  const steps = usePlaySteps({
    count: () => questions.value.length,
    isIdle: () => session.isIdle.value,
    finish: () => session.finish(),
    resumeDelayMs: ANSWER_ADVANCE_MS,
    onStep: () => {
      selected.value = []
      correct.value = []
      phase.value = 'question'
    },
  })
  const { current, viewing, advancing } = steps

  const session = usePlaySession({
    type: 'quiz',
    steps,
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      questions.value = []
      questionOrder.value = []
      selected.value = []
      answers.value = []
      correct.value = []
      checked.value = []
      phase.value = 'question'
    },
    apply: ({ quiz }) => {
      questionOrder.value = buildQuestionOrder(quiz.questions.length, Boolean(quiz.shuffleQuestions))
      questions.value = questionOrder.value.map((originalIndex) => {
        const item = quiz.questions[originalIndex]!
        return {
          text: item.text,
          imageUrl: item.imageUrl,
          selectCount: item.selectCount,
          options: shuffle(item.options, random).map(({ item: option, index }) => ({ text: option.text, imageUrl: option.imageUrl, index })),
        }
      })
      answers.value = quiz.questions.map(() => [])
      checked.value = quiz.questions.map(() => null)
      return quiz
    },
    finish: (source, version) =>
      playApi.finish(source, {
        version,
        answers: mapAnswersToOriginal(answers.value, questionOrder.value, []),
      }),
    showResult: () => {
      phase.value = 'result'
    },
    // Выбор, не отправленный к концу времени, не засчитывается: в answers он так и остаётся пустым
    onExpire: () => {
      if (phase.value === 'question') selected.value = []
    },
  })
  const { busy, timedOut, showAnswers } = session.store

  const question = computed(() => questions.value[viewing.value] ?? null)
  const reviewing = computed(() => viewing.value !== current.value)
  const canSubmit = computed(
    () =>
      question.value !== null &&
      !reviewing.value &&
      !timedOut.value &&
      !advancing.value &&
      selected.value.length === question.value.selectCount &&
      !busy.value,
  )

  // Только в фазе feedback, когда check уже вернул правильные варианты
  const feedback = computed<'correct' | 'partial' | 'wrong' | null>(() => {
    if (phase.value !== 'feedback' || reviewing.value || question.value === null) return null
    const hits = selected.value.filter((index) => correct.value.includes(index)).length
    if (hits === 0) return 'wrong'
    return hits === correct.value.length && selected.value.length === correct.value.length ? 'correct' : 'partial'
  })

  // Правильные варианты просматриваемого вопроса: те, что ученик уже видел, без новых запросов
  const viewCorrect = computed<number[] | null>(() => {
    if (reviewing.value) return checked.value[viewing.value] ?? null
    return phase.value === 'feedback' ? correct.value : null
  })

  function isSelected(index: number): boolean {
    if (reviewing.value) return answers.value[viewing.value]?.includes(index) ?? false
    return selected.value.includes(index)
  }

  // Полный выбор блокирует остальные варианты, снять отметку можно всегда.
  // При одном ответе блокировки нет: клик по другому варианту заменяет выбор, как у радиокнопок
  function isDisabled(index: number): boolean {
    if (reviewing.value || phase.value !== 'question' || busy.value || timedOut.value || advancing.value) return true
    if (question.value === null || isSelected(index) || question.value.selectCount === 1) return false
    return selected.value.length >= question.value.selectCount
  }

  function toggle(index: number): void {
    if (isDisabled(index)) return
    if (isSelected(index)) {
      selected.value = selected.value.filter((value) => value !== index)
      return
    }
    selected.value = question.value?.selectCount === 1 ? [index] : [...selected.value, index]
    // Выбрано столько вариантов, сколько нужно, — ответ засчитывается сразу
    if (canSubmit.value) void submit()
  }

  function start(newSource?: PlaySource | null, nextRandom: () => number = Math.random, initial?: PlayQuizResponse): Promise<void> {
    random = nextRandom
    return session.start(newSource, initial)
  }

  async function submit(): Promise<void> {
    if (!canSubmit.value) return
    const index = current.value
    const chosen = [...selected.value]
    answers.value[index] = chosen
    if (!showAnswers.value) {
      steps.schedule(ANSWER_ADVANCE_MS)
      return
    }
    await session.check(
      (source, version) => playApi.check(source, { version, questionIndex: questionOrder.value[index] ?? index, selected: chosen }),
      (response) => {
        correct.value = response.correct
        checked.value[index] = response.correct
        phase.value = 'feedback'
        steps.schedule(ANSWER_FEEDBACK_MS)
      },
    )
  }

  return {
    ...session.store,
    questions, current, viewing, selected, answers, correct, phase, advancing,
    question, isLast: steps.isLast, canSubmit, feedback, reviewing, viewCorrect, canPrev: steps.canPrev, canForward: steps.canForward,
    isSelected, isDisabled, toggle, start, submit, prev: steps.prev, forward: steps.forward,
  }
})
