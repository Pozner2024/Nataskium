import { assistantAskResponseSchema, type AssistantAskInput, type AssistantAskResponse } from '@nataskium/shared/schemas'
import { apiRequest } from '@/shared'

const ASSISTANT_TIMEOUT_MS = 20_000

interface AskRequestOptions {
  accessToken?: string | null
  signal?: AbortSignal
}

export const assistantApi = {
  ask(input: AssistantAskInput, options: AskRequestOptions = {}): Promise<AssistantAskResponse> {
    return apiRequest('/assistant/ask', assistantAskResponseSchema, {
      method: 'POST',
      body: input,
      accessToken: options.accessToken,
      timeoutMs: ASSISTANT_TIMEOUT_MS,
      signal: options.signal,
    })
  },
}
