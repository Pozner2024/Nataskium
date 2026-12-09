import { ASSISTANT_ANSWER_MAX_LENGTH, type AssistantAskInput, type AssistantAskResponse } from '@nataskium/shared/schemas'
import { ExternalServiceError } from '../../../shared/errors'
import type { AiProvider } from '../../../shared/infrastructure/aiProvider'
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

export function makeAskAssistant({ provider }: { provider: AiProvider | null }): AskAssistantUseCase {
  return async (input: AssistantAskInput): Promise<AssistantAskResponse> => {
    if (provider === null) {
      throw assistantUnavailable()
    }

    let raw: string
    try {
      raw = await provider.complete({
        messages: buildAssistantPrompt(input),
        temperature: ASSISTANT_TEMPERATURE,
        maxTokens: ASSISTANT_MAX_TOKENS,
      })
    } catch (error) {
      if (error instanceof ExternalServiceError) {
        console.error('ExternalServiceError', error.service, error.status)
        throw assistantUnavailable()
      }
      throw error
    }

    const answer = cleanAssistantOutput(raw)
    if (!answer) {
      throw assistantInvalidOutput()
    }

    return { answer }
  }
}
