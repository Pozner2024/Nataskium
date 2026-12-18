import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { AssistantAskResponse } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { assistantApi } from './assistantApi'
import { useNatAssistant } from './useNatAssistant'

vi.mock('./assistantApi', () => ({ assistantApi: { ask: vi.fn() } }))

describe('закрытие помощника', () => {
  it('отменяет текущий запрос и игнорирует запоздалый ответ', async () => {
    let assistant: ReturnType<typeof useNatAssistant> | undefined
    const host = defineComponent({
      setup() {
        assistant = useNatAssistant()
        return () => null
      },
    })
    const wrapper = await mountSuspended(host)
    try {
      if (!assistant) throw new Error('Помощник не инициализирован')
      const pending = Promise.withResolvers<AssistantAskResponse>()
      vi.mocked(assistantApi.ask).mockReturnValueOnce(pending.promise)
      assistant.open()
      assistant.inputText.value = 'Яблоко синее?'
      const request = assistant.submitQuestion()

      const signal = vi.mocked(assistantApi.ask).mock.calls[0]?.[1]?.signal
      expect(signal?.aborted).toBe(false)
      assistant.close()
      await nextTick()
      expect(signal?.aborted).toBe(true)
      pending.resolve({ answer: 'Запоздалый ответ' })
      await request

      expect(assistant.messages.value.map(({ sender }) => sender)).toEqual(['user'])
      expect(assistant.isTyping.value).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })
})
