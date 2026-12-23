import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useRouter } from '#imports'
import { authApi, useAuthStore } from '@/features/auth'
import { ApiError, useNatAssistantControl } from '@/shared'
import { assistantApi } from './assistantApi'
import { resolveAssistantContext } from './knowledgeBase'
import NatAssistant from './NatAssistant.vue'

vi.mock('./knowledgeBase', async (importOriginal) => {
  const original = await importOriginal<typeof import('./knowledgeBase')>()
  return { ...original, resolveAssistantContext: vi.fn(original.resolveAssistantContext) }
})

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
  vi.mocked(resolveAssistantContext).mockReset()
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

  it('при отказе refresh (401) закрывает диалог и не повторяет вопрос учителя гостем', async () => {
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
    const askSpy = vi.spyOn(assistantApi, 'ask').mockRejectedValue(new ApiError(401))

    await mountAssistant()
    await openAssistant()
    await askFreeQuestion('Как работает комбо?')
    await flushPromises()
    await nextTick()

    expect(askSpy).toHaveBeenCalledTimes(1)
    expect(askSpy.mock.calls[0]?.[1]?.accessToken).toBe('expired-token')
    expect(authStore.isAuthenticated).toBe(false)
    expect(wrapper!.get('.nat-assistant__launcher').attributes('aria-expanded')).toBe('false')
    await openAssistant()
    expect(wrapper!.findAll('.nat-assistant__msg')).toHaveLength(0)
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

    await nextTick()
    expect(wrapper!.get('.nat-assistant__launcher').attributes('aria-expanded')).toBe('false')
    await openAssistant()
    expect(wrapper!.findAll('.nat-assistant__msg')).toHaveLength(0)
    await askFreeQuestion('Можно ли экспортировать в PDF?')
    await flushPromises()
    await nextTick()

    const botMessagesAfter429 = wrapper!.findAll('.nat-assistant__msg--bot .nat-assistant__msg-text')
    expect(botMessagesAfter429.at(-1)?.text()).toContain('Вопросов пока слишком много')

    await askFreeQuestion('Есть ли тёмная тема интерфейса?')
    await flushPromises()
    await nextTick()

    const botMessagesAfter503 = wrapper!.findAll('.nat-assistant__msg--bot .nat-assistant__msg-text')
    expect(botMessagesAfter503.at(-1)?.text()).toContain('не могу ответить')
  })

  it('отменяет активный запрос через AbortController при закрытии', async () => {
    let capturedSignal: AbortSignal | undefined
    vi.spyOn(assistantApi, 'ask').mockImplementation((_input, opts) => {
      capturedSignal = opts?.signal
      return new Promise(() => {})
    })

    await mountAssistant()
    await openAssistant()
    await askFreeQuestion('Долгий вопрос вне базы')

    expect(capturedSignal?.aborted).toBe(false)

    await wrapper!.find('.nat-assistant__close').trigger('click')
    await nextTick()

    expect(capturedSignal?.aborted).toBe(true)
    expect(wrapper!.find('.nat-assistant__typing').exists()).toBe(false)
  })

  it('показывает 3 стартовых вопроса при 0 сообщениях и сворачивает их в «Частые вопросы» с фильтрацией заданного', async () => {
    vi.useFakeTimers()

    await mountAssistant()
    await openAssistant()

    const initialChips = wrapper!.findAll('.nat-assistant__chip')
    expect(initialChips).toHaveLength(3)
    expect(wrapper!.find('.nat-assistant__faq-toggle').exists()).toBe(false)

    const firstChipText = initialChips[0]!.find('.nat-assistant__chip-text').text()
    await initialChips[0]!.trigger('click')
    vi.advanceTimersByTime(600)
    await nextTick()

    const faqToggle = wrapper!.find('.nat-assistant__faq-toggle')
    expect(faqToggle.exists()).toBe(true)
    expect(faqToggle.attributes('aria-expanded')).toBe('false')
    expect(faqToggle.text()).toContain('Частые вопросы')
    expect(wrapper!.findAll('.nat-assistant__chip')).toHaveLength(0)
    expect(document.activeElement).toBe(wrapper!.find('.nat-assistant__input').element)

    await faqToggle.trigger('click')
    await nextTick()

    expect(faqToggle.attributes('aria-expanded')).toBe('true')
    expect(faqToggle.text()).toContain('Скрыть частые вопросы')

    const remainingChips = wrapper!.findAll('.nat-assistant__chips--inline .nat-assistant__chip-text')
    expect(remainingChips).toHaveLength(2)
    expect(remainingChips.map((node) => node.text())).not.toContain(firstChipText)
  })

  it('в кабинете показывает 3 стартовых вопроса, а после ответа — все остальные', async () => {
    vi.mocked(resolveAssistantContext).mockReturnValue('teacher')
    vi.useFakeTimers()

    await mountAssistant()
    await openAssistant()

    expect(wrapper!.findAll('.nat-assistant__chip')).toHaveLength(3)

    await wrapper!.find('.nat-assistant__chip').trigger('click')
    vi.advanceTimersByTime(600)
    await nextTick()
    await wrapper!.find('.nat-assistant__faq-toggle').trigger('click')

    const questions = wrapper!.findAll('.nat-assistant__chips--inline .nat-assistant__chip-text').map((node) => node.text())
    expect(questions).toHaveLength(6)
    expect(questions).toEqual(expect.arrayContaining(['Где посмотреть отчёт?', 'Как вернуть удалённое задание?']))
  })

  it('переключает шапку в компактный вид при ≥ 3 сообщениях и сбрасывает диалог по «Сначала»', async () => {
    vi.useFakeTimers()

    await mountAssistant()
    await openAssistant()

    expect(wrapper!.find('.nat-assistant__header--compact').exists()).toBe(false)
    expect(wrapper!.find('.nat-assistant__reset').exists()).toBe(false)

    // 1-й обмен = 2 сообщения (user + bot): шапка ещё обычная
    await wrapper!.find('.nat-assistant__chip').trigger('click')
    vi.advanceTimersByTime(600)
    await nextTick()

    expect(wrapper!.findAll('.nat-assistant__msg')).toHaveLength(2)
    expect(wrapper!.find('.nat-assistant__header--compact').exists()).toBe(false)
    expect(wrapper!.find('.nat-assistant__reset').exists()).toBe(false)

    // 2-й обмен из FAQ = 3+ сообщения: шапка компактная, появляется кнопка «Сначала»
    await wrapper!.find('.nat-assistant__faq-toggle').trigger('click')
    await nextTick()
    await wrapper!.find('.nat-assistant__chips--inline .nat-assistant__chip').trigger('click')
    vi.advanceTimersByTime(600)
    await nextTick()

    expect(wrapper!.findAll('.nat-assistant__msg').length).toBeGreaterThanOrEqual(3)
    expect(wrapper!.find('.nat-assistant__header--compact').exists()).toBe(true)
    expect(wrapper!.find('.nat-assistant__reset').exists()).toBe(true)

    // Сброс диалога возвращает стартовое состояние и сохраняет фокус внутри диалога
    await wrapper!.find('.nat-assistant__reset').trigger('click')
    await nextTick()

    expect(wrapper!.find('.nat-assistant__header--compact').exists()).toBe(false)
    expect(wrapper!.find('.nat-assistant__reset').exists()).toBe(false)
    expect(wrapper!.find('.nat-assistant__faq-toggle').exists()).toBe(false)
    expect(wrapper!.findAll('.nat-assistant__chip')).toHaveLength(3)
    expect(document.activeElement).toBe(wrapper!.find('.nat-assistant__input').element)
  })

  it('размонтирование открытого ассистента на мобильном снимает блокировку скролла страницы', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)

    await mountAssistant()
    await openAssistant()

    expect(document.documentElement.style.overflow).toBe('hidden')

    wrapper!.unmount()
    wrapper = null

    expect(document.documentElement.style.overflow).toBe('')
  })

  it('если openAssistant вызван до монтирования ленивого чанка, активирует Escape, фокус и блокировку скролла', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)
    const control = useNatAssistantControl()
    control.openAssistant()

    await mountAssistant()
    await nextTick()

    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(document.activeElement).toBe(wrapper!.find('.nat-assistant__close').element)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()

    expect(control.isOpen.value).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('кнопка уменьшается при прокрутке вниз и возвращается при прокрутке вверх', async () => {
    await mountAssistant()
    const scrollTo = async (y: number) => {
      vi.spyOn(window, 'scrollY', 'get').mockReturnValue(y)
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
    }

    await scrollTo(200)
    expect(wrapper!.find('.nat-assistant--compact').exists()).toBe(true)

    await scrollTo(100)
    expect(wrapper!.find('.nat-assistant--compact').exists()).toBe(false)
    vi.restoreAllMocks()
  })
})
