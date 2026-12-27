import { ASSISTANT_ANSWER_MAX_LENGTH, ASSISTANT_MAX_BUDGET_MS, type AssistantAskInput, type AssistantAskResponse } from '@nataskium/shared/schemas'
import { ExternalServiceError } from '../../../shared/errors'
import { createAiOperation } from '../../../shared/application/aiOperation'
import type { AiProvider } from '../../../shared/application/aiProvider'
import type { AskAssistantUseCase } from '../types'
import { assistantInvalidOutput, assistantUnavailable } from './assistantErrors'
import { buildAssistantPrompt } from './buildAssistantPrompt'

const ASSISTANT_TEMPERATURE = 0.3
const ASSISTANT_MAX_TOKENS = 300
const THINK_BLOCK_PATTERN = /<think>[\s\S]*?<\/think>/gi
const UNCLOSED_THINK_PATTERN = /<think>[\s\S]*$/gi

function cleanAssistantOutput(raw: string): string {
  const withoutThink = raw.replace(THINK_BLOCK_PATTERN, '').replace(UNCLOSED_THINK_PATTERN, '')
  const normalized = withoutThink.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (normalized.length <= ASSISTANT_ANSWER_MAX_LENGTH) return normalized
  return normalized.slice(0, ASSISTANT_ANSWER_MAX_LENGTH).trimEnd()
}

export function makeAskAssistant({
  provider,
  timeoutMs = ASSISTANT_MAX_BUDGET_MS,
}: { provider: AiProvider | null; timeoutMs?: number }): AskAssistantUseCase {
  return async (input: AssistantAskInput, requestSignal?: AbortSignal): Promise<AssistantAskResponse> => {
    const operation = createAiOperation(timeoutMs, requestSignal)
    operation.ensureActive()
    if (provider === null) {
      throw assistantUnavailable()
    }

    let raw: string
    try {
      raw = await provider.complete({
        messages: buildAssistantPrompt(input),
        signal: operation.signal,
        temperature: ASSISTANT_TEMPERATURE,
        maxTokens: ASSISTANT_MAX_TOKENS,
      })
    } catch (error) {
      operation.ensureActive()
      if (error instanceof ExternalServiceError) {
        console.error('ExternalServiceError', error.service, error.status)
        // 503 возвращает дневной лимит, поэтому после выполненного вызова отвечаем 502
        throw error.wasAnswered ? assistantInvalidOutput() : assistantUnavailable()
      }
      throw error
    }

    const answer = cleanAssistantOutput(raw)
    operation.ensureActive()
    if (!answer) {
      throw assistantInvalidOutput()
    }

    return { answer }
  }
}
