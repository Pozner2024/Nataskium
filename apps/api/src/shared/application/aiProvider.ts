export interface AiMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiChatOptions {
  messages: readonly AiMessage[]
  temperature: number
  maxTokens: number
  signal?: AbortSignal
}

export interface AiProvider {
  complete(options: AiChatOptions): Promise<string>
}
