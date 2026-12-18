import { AI_CLIENT_NETWORK_MARGIN_MS, AI_GENERATION_MAX_BUDGET_MS, aiGenerateResponseSchema, type AiGenerateInput, type AiGenerateResponse } from '@nataskium/shared/schemas'
import { apiRequest } from '@/shared'

const AI_REQUEST_TIMEOUT_MS = AI_GENERATION_MAX_BUDGET_MS + AI_CLIENT_NETWORK_MARGIN_MS

export const aiApi = {
  generate(input: AiGenerateInput, accessToken: string, signal?: AbortSignal): Promise<AiGenerateResponse> {
    return apiRequest('/ai/generate', aiGenerateResponseSchema, {
      method: 'POST',
      body: input,
      accessToken,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      signal,
    })
  },
}
