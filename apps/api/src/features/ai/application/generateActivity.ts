import { QUIZ_ACTIVITY, type AiGenerateInput, type AiGenerateResponse } from '@nataskium/shared/schemas'
import { ExternalServiceError } from '../../../shared/errors'
import type { AiProvider } from '../../../shared/infrastructure'
import type { AiGenerateUseCase } from '../types'
import { aiInvalidOutput, aiUnavailable, aiUnsupportedKind } from './aiErrors'
import { buildQuizPrompt } from './buildQuizPrompt'
import { parseQuizOutput } from './parseQuizOutput'

const PRIMARY_TEMPERATURE = 0.7
const RETRY_TEMPERATURE = 0.2
const BASE_MAX_TOKENS = 1024
const TOKENS_PER_QUESTION = 220
const MAX_COMPLETION_TOKENS = 6144

function maxTokensForQuiz(questionCount: number): number {
  return Math.min(MAX_COMPLETION_TOKENS, BASE_MAX_TOKENS + questionCount * TOKENS_PER_QUESTION)
}

export function makeGenerateActivity({ provider }: { provider: AiProvider | null }): AiGenerateUseCase {
  return async (input: AiGenerateInput): Promise<AiGenerateResponse> => {
    if (input.kind !== QUIZ_ACTIVITY) {
      throw aiUnsupportedKind()
    }
    if (provider === null) {
      throw aiUnavailable()
    }

    const maxTokens = maxTokensForQuiz(input.count)
    const attempts = [
      { temperature: PRIMARY_TEMPERATURE, isRetry: false },
      { temperature: RETRY_TEMPERATURE, isRetry: true },
    ] as const

    for (const attempt of attempts) {
      let raw: string
      try {
        raw = await provider.complete({
          messages: buildQuizPrompt(input, attempt.isRetry),
          temperature: attempt.temperature,
          maxTokens,
        })
      } catch (error) {
        if (error instanceof ExternalServiceError) {
          console.error('ExternalServiceError', error.service, error.status)
          throw aiUnavailable()
        }
        throw error
      }

      const parsed = parseQuizOutput(raw, input.count)
      if (parsed.ok) return parsed.data
    }

    console.error('AiInvalidOutput')
    throw aiInvalidOutput()
  }
}
