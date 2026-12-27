import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  comboPlayApi,
  type PlayComboAnswer,
  type PlayComboBlock,
  type PlayComboCheckResponse,
  type PlayComboFinishResponse,
} from '@/entities/combo'
import { usePlaySession, usePlaySteps } from '@/features/play-core'
import { buildQuestionOrder, mapAnswersToOriginal, mapOriginalToDisplay } from '@/features/play-session'
import type { ComboPhase } from './types'

type Review = NonNullable<PlayComboFinishResponse['review']>

export const COMBO_FEEDBACK_CORRECT_MS = 1200
export const COMBO_FEEDBACK_WRONG_MS = 2000
export const COMBO_ADVANCE_MS = 500

export function isCheckCorrect(check: PlayComboCheckResponse, answer: PlayComboAnswer | null): boolean {
  if (check.kind === 'quiz') {
    const selected = answer?.kind === 'quiz' ? answer.selected : []
    return selected.length === check.correct.length && selected.every((i) => check.correct.includes(i))
  }
  if (check.kind === 'missingletters') {
    return check.results.every(Boolean)
  }
  if (check.kind === 'rankorder') {
    return check.correctPositions.every(Boolean)
  }
  return check.correct
}

export const useComboPlayStore = defineStore('combo-play', () => {
  const blocks = ref<PlayComboBlock[]>([])
  const questionOrder = ref<number[]>([])
  const answers = ref<(PlayComboAnswer | null)[]>([])
  const checked = ref<(PlayComboCheckResponse | null)[]>([])
  const phase = ref<ComboPhase>('question')
  const review = ref<Review | null>(null)

  const steps = usePlaySteps({
    count: () => blocks.value.length,
    isIdle: () => session.isIdle.value,
    finish: () => session.finish(),
    resumeDelayMs: COMBO_ADVANCE_MS,
  })

  const session = usePlaySession({
    type: 'combo',
    steps,
    isFinished: () => phase.value === 'result',
    resetGame: () => {
      blocks.value = []
      questionOrder.value = []
      answers.value = []
      checked.value = []
      phase.value = 'question'
      review.value = null
    },
    apply: (response) => {
      questionOrder.value = buildQuestionOrder(response.blocks.length, Boolean(response.shuffleQuestions))
      blocks.value = mapOriginalToDisplay(response.blocks, questionOrder.value)
      answers.value = response.blocks.map(() => null)
      checked.value = response.blocks.map(() => null)
      return response
    },
    finish: (source, version) =>
      comboPlayApi.finish(source, {
        version,
        answers: mapAnswersToOriginal(answers.value, questionOrder.value, null),
      }),
    showResult: (response: PlayComboFinishResponse) => {
      review.value = response.review ? mapOriginalToDisplay(response.review, questionOrder.value) : null
      phase.value = 'result'
    },
  })

  const block = computed(() => blocks.value[steps.viewing.value] ?? null)
  const checkState = computed(() => checked.value[steps.viewing.value] ?? null)

  async function submit(answer: PlayComboAnswer): Promise<void> {
    if (!steps.canAct.value) return
    const index = steps.current.value
    answers.value[index] = answer
    if (!session.store.showAnswers.value) {
      steps.schedule(COMBO_ADVANCE_MS)
      return
    }
    await session.check(
      (source, version) =>
        comboPlayApi.check(source, {
          version,
          blockIndex: questionOrder.value[index] ?? index,
          answer,
        }),
      (response) => {
        checked.value[index] = response
        steps.schedule(isCheckCorrect(response, answer) ? COMBO_FEEDBACK_CORRECT_MS : COMBO_FEEDBACK_WRONG_MS)
      },
    )
  }

  return {
    ...session.store,
    blocks, answers, checked, checkState, phase, review, block,
    current: steps.current, viewing: steps.viewing, advancing: steps.advancing, isLast: steps.isLast,
    canAnswer: steps.canAct, canPrev: steps.canPrev, canForward: steps.canForward,
    start: session.start, submit, prev: steps.prev, forward: steps.forward,
  }
})
