import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import { assistantApi } from './assistantApi'
import { useNatAssistant } from './useNatAssistant'

vi.mock('./assistantApi', () => ({ assistantApi: { ask: vi.fn() } }))

const TEACHER = {
  id: 'teacher-1',
  email: 'teacher@example.com',
  displayName: 'Учитель',
  hasPassword: true,
  hasGoogle: false,
}

let wrapper: Awaited<ReturnType<typeof mountSuspended>> | null = null

async function mountAssistant() {
  let assistant: ReturnType<typeof useNatAssistant> | undefined
  const host = defineComponent({
    setup() {
      assistant = useNatAssistant()
      return () => null
    },
  })
  wrapper = await mountSuspended(host)
  if (!assistant) throw new Error('Помощник не инициализирован')
  return assistant
}

function changeLogin() {
  useAuthStore().setSession({ accessToken: 'access-2', teacher: { ...TEACHER, id: 'teacher-2' } })
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  useAuthStore().clearSession()
  vi.restoreAllMocks()
})

describe('сброс диалога при смене входа', () => {
  it.each([false, true])('очищает переписку и черновик, когда диалог открыт: %s', async (open) => {
    const assistant = await mountAssistant()
    assistant.messages.value.push({ id: 1, sender: 'user', text: 'Личное сообщение' })
    assistant.inputText.value = 'Незавершённый вопрос'
    if (open) assistant.open()

    changeLogin()
    await nextTick()

    expect(assistant.messages.value).toEqual([])
    expect(assistant.inputText.value).toBe('')
    expect(assistant.isOpen.value).toBe(false)
  })

  it('не повторяет запрос гостем, если вход сменился до ответа 401', async () => {
    const assistant = await mountAssistant()
    useAuthStore().setSession({ accessToken: 'access-1', teacher: TEACHER })
    let rejectAsk!: (error: ApiError) => void
    vi.mocked(assistantApi.ask).mockImplementationOnce(
      () => new Promise((_resolve, reject) => { rejectAsk = reject }),
    )

    assistant.open()
    assistant.inputText.value = 'Яблоко синее?'
    const request = assistant.submitQuestion()
    expect(assistantApi.ask).toHaveBeenCalledTimes(1)

    changeLogin()
    rejectAsk(new ApiError(401))
    await request
    await nextTick()

    expect(assistantApi.ask).toHaveBeenCalledTimes(1)
    expect(assistant.messages.value).toEqual([])
    expect(assistant.inputText.value).toBe('')
    expect(assistant.isOpen.value).toBe(false)
  })
})
