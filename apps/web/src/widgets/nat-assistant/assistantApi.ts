import { AI_CLIENT_NETWORK_MARGIN_MS, ASSISTANT_MAX_BUDGET_MS, assistantAskResponseSchema, type AssistantAskInput, type AssistantAskResponse } from '@nataskium/shared/schemas'
import { apiRequest } from '@/shared'

const ASSISTANT_TIMEOUT_MS = ASSISTANT_MAX_BUDGET_MS + AI_CLIENT_NETWORK_MARGIN_MS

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
