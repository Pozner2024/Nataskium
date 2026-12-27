import { AI_GENERATION_DEFAULT_BUDGET_MS, type AiGenerateInput, type AiGenerateResponse } from '@nataskium/shared/schemas'
import { ExternalServiceError } from '../../../shared/errors'
import { createAiOperation } from '../../../shared/application/aiOperation'
import type { AiProvider } from '../../../shared/application/aiProvider'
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

export function makeGenerateActivity({
  provider,
  timeoutMs = AI_GENERATION_DEFAULT_BUDGET_MS,
}: { provider: AiProvider | null; timeoutMs?: number }): AiGenerateUseCase {
  return async (input: AiGenerateInput, requestSignal?: AbortSignal): Promise<AiGenerateResponse> => {
    const operation = createAiOperation(timeoutMs, requestSignal)
    operation.ensureActive()
    if (provider === null) {
      throw aiUnavailable()
    }

    const maxTokens = maxTokensFor(input.count)
    const attempts = [
      { temperature: PRIMARY_TEMPERATURE, isRetry: false },
      { temperature: RETRY_TEMPERATURE, isRetry: true },
    ] as const

    for (const attempt of attempts) {
      operation.ensureActive()
      let raw: string
      try {
        raw = await provider.complete({
          messages: buildActivityPrompt(input, attempt.isRetry),
          signal: operation.signal,
          temperature: attempt.temperature,
          maxTokens,
        })
      } catch (error) {
        operation.ensureActive()
        if (error instanceof ExternalServiceError) {
          console.error('ExternalServiceError', error.service, error.status)
          // 503 возвращает дневной лимит, поэтому после выполненного вызова отвечаем 502
          throw attempt.isRetry || error.wasAnswered ? aiInvalidOutput() : aiUnavailable()
        }
        throw error
      }

      const parsed = parseActivityOutput(raw, input)
      operation.ensureActive()
      if (parsed.ok) return parsed.data
    }

    console.error('AiInvalidOutput')
    throw aiInvalidOutput()
  }
}
