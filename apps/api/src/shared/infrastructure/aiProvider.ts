import { z } from 'zod'
import type { AiChatOptions, AiProvider } from '../application/aiProvider'
import type { Env } from '../config'
import { ExternalServiceError } from '../errors'

const SERVICE_NAME = 'ai-provider'
const CHAT_COMPLETIONS_PATH = '/chat/completions'

export interface OpenAiCompatibleConfig {
  baseUrl: string
  apiKey: string
  model: string
  timeoutMs: number
}

const chatCompletionResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().min(1),
        }),
      }),
    )
    .min(1),
})

export function makeOpenAiCompatibleProvider(
  config: OpenAiCompatibleConfig,
  fetchImpl: typeof fetch = fetch,
): AiProvider {
  const endpoint = `${config.baseUrl}${CHAT_COMPLETIONS_PATH}`

  return {
    async complete(options: AiChatOptions): Promise<string> {
      const signal = options.signal ?? AbortSignal.timeout(config.timeoutMs)
      signal.throwIfAborted()
      let response: Response
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages: options.messages,
            temperature: options.temperature,
            max_tokens: options.maxTokens,
          }),
          signal,
        })
      } catch {
        signal.throwIfAborted()
        throw new ExternalServiceError(SERVICE_NAME, null)
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined)
        signal.throwIfAborted()
        throw new ExternalServiceError(SERVICE_NAME, response.status)
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        signal.throwIfAborted()
        throw new ExternalServiceError(SERVICE_NAME, response.status)
      }

      signal.throwIfAborted()
      const parsed = chatCompletionResponseSchema.safeParse(payload)
      if (!parsed.success) {
        throw new ExternalServiceError(SERVICE_NAME, response.status)
      }

      return parsed.data.choices[0]!.message.content
    },
  }
}

export function createAiProvider(env: Env): AiProvider | null {
  if (env.AI_BASE_URL === undefined || env.AI_API_KEY === undefined || env.AI_MODEL === undefined) {
    return null
  }
  return makeOpenAiCompatibleProvider({
    baseUrl: env.AI_BASE_URL,
    apiKey: env.AI_API_KEY,
    model: env.AI_MODEL,
    timeoutMs: env.AI_TIMEOUT_MS,
  })
}
