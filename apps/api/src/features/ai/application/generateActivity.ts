import type { AiGenerateInput, AiGenerateResponse } from '@nataskium/shared/schemas'
import { ExternalServiceError } from '../../../shared/errors'
import type { AiProvider } from '../../../shared/infrastructure'
import type { AiGenerateUseCase } from '../types'
import { aiInvalidOutput, aiUnavailable } from './aiErrors'
import { buildActivityPrompt } from './buildActivityPrompt'
import { parseActivityOutput } from './parseActivityOutput'

const PRIMARY_TEMPERATURE = 0.7
const RETRY_TEMPERATURE = 0.2
const BASE_MAX_TOKENS = 1024
const TOKENS_PER_ITEM = 220
const MAX_COMPLETION_TOKENS = 6144

function maxTokensFor(count: number): number {
  return Math.min(MAX_COMPLETION_TOKENS, BASE_MAX_TOKENS + count * TOKENS_PER_ITEM)
}

export function makeGenerateActivity({ provider }: { provider: AiProvider | null }): AiGenerateUseCase {
  return async (input: AiGenerateInput): Promise<AiGenerateResponse> => {
    if (provider === null) {
      throw aiUnavailable()
    }

    const maxTokens = maxTokensFor(input.count)
    const attempts = [
      { temperature: PRIMARY_TEMPERATURE, isRetry: false },
      { temperature: RETRY_TEMPERATURE, isRetry: true },
    ] as const

    for (const attempt of attempts) {
      let raw: string
      try {
        raw = await provider.complete({
          messages: buildActivityPrompt(input, attempt.isRetry),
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

      const parsed = parseActivityOutput(raw, input)
      if (parsed.ok) return parsed.data
    }

    console.error('AiInvalidOutput')
    throw aiInvalidOutput()
  }
}
