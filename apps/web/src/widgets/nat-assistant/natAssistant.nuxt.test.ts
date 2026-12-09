import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useRouter } from '#imports'
import { authApi, useAuthStore } from '@/features/auth'
import { ApiError } from '@/shared'
import { assistantApi } from './assistantApi'
import NatAssistant from './NatAssistant.vue'

let wrapper: VueWrapper | null = null

async function mountAssistant() {
  wrapper = await mountSuspended(NatAssistant, { attachTo: document.body })
  return wrapper
}

async function openAssistant() {
  await wrapper!.find('.nat-assistant__launcher').trigger('click')
  await nextTick()
}

async function askFreeQuestion(text: string) {
  await wrapper!.find('.nat-assistant__input').setValue(text)
  await wrapper!.find('.nat-assistant__composer').trigger('submit')
  await nextTick()
}

function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  useAuthStore().clearSession()
  vi.restoreAllMocks()
  vi.useRealTimers()
  await useRouter().push('/')
})

describe('NatAssistant', () => {
  it('отвечает локально по чипсу и при совпадении в базе знаний без вызова API', async () => {
    vi.useFakeTimers()
    const askSpy = vi.spyOn(assistantApi, 'ask')

    await mountAssistant()
    await openAssistant()

    await wrapper!.find('.nat-assistant__chip').trigger('click')
    vi.advanceTimersByTime(600)
    await nextTick()

    expect(askSpy).not.toHaveBeenCalled()
    expect(wrapper!.findAll('.nat-assistant__msg--bot')).toHaveLength(1)

    await askFreeQuestion('Как настроить шкалу оценок?')
    vi.advanceTimersByTime(600)
    await nextTick()

    expect(askSpy).not.toHaveBeenCalled()
    expect(wrapper!.findAll('.nat-assistant__msg--bot')).toHaveLength(2)
  })

  it('отправляет свободный вопрос в API, блокирует кнопку отправки и показывает ответ', async () => {
    let resolveAsk!: (value: { answer: string }) => void
    const askSpy = vi.spyOn(assistantApi, 'ask').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAsk = resolve
        }),
    )

    await mountAssistant()
    await openAssistant()
    await askFreeQuestion('Можно ли распечатать карточки на бумаге?')

    expect(askSpy).toHaveBeenCalledTimes(1)
    expect(askSpy.mock.calls[0]?.[0]).toEqual({
      question: 'Можно ли распечатать карточки на бумаге?',
      context: 'home',
      locale: 'ru',
    })
    expect(wrapper!.find('.nat-assistant__send').attributes('disabled')).toBeDefined()
    expect(wrapper!.find('.nat-assistant__typing').exists()).toBe(true)

    // Повторная отправка во время isTyping игнорируется
    await askFreeQuestion('Ещё один вопрос')
    expect(askSpy).toHaveBeenCalledTimes(1)

    resolveAsk({ answer: 'Сейчас кроссворд работает в браузере, печати пока нет.' })
    await flushPromises()
    await nextTick()

    expect(wrapper!.find('.nat-assistant__send').attributes('disabled')).toBeUndefined()
    expect(wrapper!.find('.nat-assistant__typing').exists()).toBe(false)
    expect(wrapper!.find('.nat-assistant__msg--bot .nat-assistant__msg-text').text()).toBe(
      'Сейчас кроссворд работает в браузере, печати пока нет.',
    )
  })

  it('для авторизованного учителя передаёт токен и откатывается на гостя при провале refresh (401)', async () => {
    const authStore = useAuthStore()
    authStore.setSession({
      accessToken: 'expired-token',
      teacher: {
        id: 'teacher-1',
        email: 'teacher@example.com',
        displayName: 'Учитель',
        hasPassword: true,
        hasGoogle: false,
      },
    })

    vi.spyOn(authApi, 'refresh').mockRejectedValue(new ApiError(401))
    const askSpy = vi
      .spyOn(assistantApi, 'ask')
      .mockRejectedValueOnce(new ApiError(401))
      .mockResolvedValueOnce({ answer: 'Ответ как для гостя' })

    await mountAssistant()
    await openAssistant()
    await askFreeQuestion('Как работает комбо?')
    await flushPromises()
    await nextTick()

    expect(askSpy).toHaveBeenCalledTimes(2)
    expect(askSpy.mock.calls[0]?.[1]?.accessToken).toBe('expired-token')
    expect(askSpy.mock.calls[1]?.[1]?.accessToken).toBeUndefined()
    expect(wrapper!.find('.nat-assistant__msg--bot .nat-assistant__msg-text').text()).toBe('Ответ как для гостя')
  })

  it('показывает разные мягкие сообщения при 429 для гостя и учителя, и фоллбэк при 503', async () => {
    vi.spyOn(assistantApi, 'ask').mockRejectedValueOnce(new ApiError(429))

    await mountAssistant()
    await openAssistant()
    await askFreeQuestion('Вопрос гостя вне базы')
    await flushPromises()
    await nextTick()

    expect(wrapper!.find('.nat-assistant__msg--bot .nat-assistant__msg-text').text()).toContain('для гостей')

    useAuthStore().setSession({
      accessToken: 'valid-token',
      teacher: {
        id: 'teacher-1',
        email: 'teacher@example.com',
        displayName: 'Учитель',
        hasPassword: true,
        hasGoogle: false,
      },
    })
    vi.spyOn(assistantApi, 'ask')
      .mockRejectedValueOnce(new ApiError(429))
      .mockRejectedValueOnce(new ApiError(503))

    await askFreeQuestion('Можно ли экспортировать в PDF?')
    await flushPromises()
    await nextTick()

    const botMessagesAfter429 = wrapper!.findAll('.nat-assistant__msg--bot .nat-assistant__msg-text')
    expect(botMessagesAfter429.at(-1)?.text()).toContain('Слишком много свободных вопросов')

    await askFreeQuestion('Есть ли тёмная тема интерфейса?')
    await flushPromises()
    await nextTick()

    const botMessagesAfter503 = wrapper!.findAll('.nat-assistant__msg--bot .nat-assistant__msg-text')
    expect(botMessagesAfter503.at(-1)?.text()).toContain('временно не могу')
  })

  it('отменяет активный запрос через AbortController при сбросе и закрытии', async () => {
    let capturedSignal: AbortSignal | undefined
    vi.spyOn(assistantApi, 'ask').mockImplementation((_input, opts) => {
      capturedSignal = opts?.signal
      return new Promise(() => {})
    })

    await mountAssistant()
    await openAssistant()
    await askFreeQuestion('Долгий вопрос вне базы')

    expect(capturedSignal?.aborted).toBe(false)

    await wrapper!.find('.nat-assistant__reset').trigger('click')
    await nextTick()

    expect(capturedSignal?.aborted).toBe(true)
    expect(wrapper!.findAll('.nat-assistant__msg')).toHaveLength(0)
  })
})
