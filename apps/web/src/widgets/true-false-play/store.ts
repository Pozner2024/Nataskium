import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { trueFalsePlayApi, type PlayTrueFalseFinishResponse } from '@/entities/true-false'
import { usePlaySession, usePlaySteps } from '@/features/play-core'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import type { TrueFalsePhase } from './types'

type Review = NonNullable<PlayTrueFalseFinishResponse['review']>

// Пауза, чтобы ученик успел увидеть подсветку ответа, прежде чем покажется следующее утверждение
export const ANSWER_FEEDBACK_MS = 1200
export const ANSWER_ADVANCE_MS = 500

// Правильный ответ приходит лишь после check (только вердикт) и в review итога, и только при showAnswers
export const useTrueFalsePlayStore = defineStore('true-false-play', () => {
  const statements = ref<string[]>([])
  const questionOrder = ref<number[]>([])
  // answers[i] — ответ на утверждение i, null — не отвечено
  const answers = ref<(boolean | null)[]>([])
  // Вердикты только те, что пришли от сервера через check
  const verdicts = ref<(boolean | null)[]>([])
  const phase = ref<TrueFalsePhase>('question')
  const review = ref<Review | null>(null)

  const steps = usePlaySteps({
    count: () => statements.value.length,
    isIdle: () => session.isIdle.value,
    finish: () => session.finish(),
    resumeDelayMs: ANSWER_ADVANCE_MS,
  })

  const session = usePlaySession({
    type: 'truefalse',
    steps,
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      statements.value = []
      questionOrder.value = []
      answers.value = []
      verdicts.value = []
      phase.value = 'question'
      review.value = null
    },
    apply: ({ trueFalse }) => {
      questionOrder.value = buildQuestionOrder(trueFalse.statements.length, Boolean(trueFalse.shuffleQuestions))
      statements.value = mapOriginalToDisplay(trueFalse.statements, questionOrder.value)
      answers.value = trueFalse.statements.map(() => null)
      verdicts.value = trueFalse.statements.map(() => null)
      return trueFalse
    },
    // Ответ, не дошедший до check к концу времени, остаётся в answers: сервер всё равно оценит его при finish
    finish: (source, version) =>
      trueFalsePlayApi.finish(source, {
        version,
        answers: mapAnswersToOriginal(answers.value, questionOrder.value, null),
      }),
    showResult: (response: PlayTrueFalseFinishResponse) => {
      review.value = response.review ? mapOriginalToDisplay(response.review, questionOrder.value) : null
      phase.value = 'result'
    },
  })

  const statement = computed(() => statements.value[steps.viewing.value] ?? null)
  const verdict = computed(() => verdicts.value[steps.viewing.value] ?? null)

  async function answer(value: boolean): Promise<void> {
    if (!steps.canAct.value) return
    const index = steps.current.value
    answers.value[index] = value
    if (!session.store.showAnswers.value) {
      steps.schedule(ANSWER_ADVANCE_MS)
      return
    }
    await session.check(
      (source, version) =>
        trueFalsePlayApi.check(source, {
          version,
          index: questionOrder.value[index] ?? index,
          answer: value,
        }),
      (response) => {
        verdicts.value[index] = response.correct
        steps.schedule(ANSWER_FEEDBACK_MS)
      },
    )
  }

  return {
    ...session.store,
    statements, answers, verdict, verdicts, phase, review, statement,
    current: steps.current, viewing: steps.viewing, advancing: steps.advancing, isLast: steps.isLast,
    canAnswer: steps.canAct, canPrev: steps.canPrev, canForward: steps.canForward,
    start: session.start, answer, prev: steps.prev, forward: steps.forward,
  }
})
