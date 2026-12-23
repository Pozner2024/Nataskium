import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { shortAnswerPlayApi, type PlayShortAnswerFinishResponse, type PlayShortAnswerQuestion } from '@/entities/short-answer'
import { usePlaySession, usePlaySteps } from '@/features/play-core'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import type { ShortAnswerCheckState, ShortAnswerPhase } from './types'

type Review = NonNullable<PlayShortAnswerFinishResponse['review']>

// Пауза при показе результата (при ошибке чуть дольше, чтобы успеть прочитать правильный ответ)
export const ANSWER_FEEDBACK_CORRECT_MS = 1200
export const ANSWER_FEEDBACK_WRONG_MS = 2000
export const ANSWER_ADVANCE_MS = 500

export const useShortAnswerPlayStore = defineStore('short-answer-play', () => {
  const questions = ref<PlayShortAnswerQuestion[]>([])
  const questionOrder = ref<number[]>([])
  const answers = ref<(string | null)[]>([])
  const checked = ref<(ShortAnswerCheckState | null)[]>([])
  const phase = ref<ShortAnswerPhase>('question')
  const review = ref<Review | null>(null)

  const steps = usePlaySteps({
    count: () => questions.value.length,
    isIdle: () => session.isIdle.value,
    finish: () => session.finish(),
    resumeDelayMs: ANSWER_ADVANCE_MS,
  })

  const session = usePlaySession({
    type: 'shortanswer',
    steps,
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      questions.value = []
      questionOrder.value = []
      answers.value = []
      checked.value = []
      phase.value = 'question'
      review.value = null
    },
    apply: (response) => {
      questionOrder.value = buildQuestionOrder(response.questions.length, Boolean(response.shuffleQuestions))
      questions.value = mapOriginalToDisplay(response.questions, questionOrder.value)
      answers.value = response.questions.map(() => null)
      checked.value = response.questions.map(() => null)
      return response
    },
    finish: (source, version) =>
      shortAnswerPlayApi.finish(source, {
        version,
        answers: mapAnswersToOriginal(answers.value, questionOrder.value, null),
      }),
    showResult: (response: PlayShortAnswerFinishResponse) => {
      review.value = response.review ? mapOriginalToDisplay(response.review, questionOrder.value) : null
      phase.value = 'result'
    },
  })

  const question = computed(() => questions.value[steps.viewing.value] ?? null)
  const checkState = computed(() => checked.value[steps.viewing.value] ?? null)

  async function submit(rawAnswer: string): Promise<void> {
    const answer = rawAnswer.trim()
    if (!steps.canAct.value || answer === '') return
    const index = steps.current.value
    answers.value[index] = answer
    if (!session.store.showAnswers.value) {
      steps.schedule(ANSWER_ADVANCE_MS)
      return
    }
    await session.check(
      (source, version) =>
        shortAnswerPlayApi.check(source, {
          version,
          questionIndex: questionOrder.value[index] ?? index,
          answer,
        }),
      (response) => {
        checked.value[index] = response
        steps.schedule(response.correct ? ANSWER_FEEDBACK_CORRECT_MS : ANSWER_FEEDBACK_WRONG_MS)
      },
    )
  }

  return {
    ...session.store,
    questions, answers, checked, checkState, phase, review, question,
    current: steps.current, viewing: steps.viewing, advancing: steps.advancing, isLast: steps.isLast,
    canAnswer: steps.canAct, canPrev: steps.canPrev, canForward: steps.canForward,
    start: session.start, submit, prev: steps.prev, forward: steps.forward,
  }
})
