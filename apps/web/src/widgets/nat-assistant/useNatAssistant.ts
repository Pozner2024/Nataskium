import { DEFAULT_LOCALE, isLocale, type Locale } from '@nataskium/shared/locales'
import type { AssistantAskInput, AssistantAskResponse } from '@nataskium/shared/schemas'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute } from '#imports'
import { authorizedRequest, useAuthStore } from '@/features/auth'
import { ApiError, useNatAssistantControl } from '@/shared'
import { assistantApi } from './assistantApi'
import {
  ASSISTANT_ARTICLES,
  findAssistantAnswer,
  isHiddenAssistantRoute,
  parseKeywords,
  resolveAssistantContext,
} from './knowledgeBase'
import type { AssistantArticleId, AssistantMessage, ResolvedAssistantArticle } from './types'

const TYPING_APPEAR_DELAY_MS = 110
const REPLY_DELAY_MS = 480
const OPEN_HAPPY_DELAY_MS = 340
const OPEN_HAPPY_DURATION_MS = 950
const REPLY_HAPPY_DURATION_MS = 950
const MAX_STARTER_CHIPS = 3
const UNAUTHORIZED_STATUS = 401
const GUEST_AI_DISABLED_STATUS = 403
const RATE_LIMIT_STATUS = 429
const SERVICE_UNAVAILABLE_STATUS = 503
const TIMEOUT_STATUS = 504

interface UseNatAssistantOptions {
  onHappy?: (durationMs: number) => void
}

export function useNatAssistant(options: UseNatAssistantOptions = {}) {
  const route = useRoute()
  const { locale, t } = useI18n()
  const authStore = useAuthStore()

  const { isOpen, isLauncherHighlighted } = useNatAssistantControl()
  const isTyping = ref(false)
  const inputText = ref('')
  const messages = ref<AssistantMessage[]>([])

  let nextMessageId = 1
  let isReducedMotion = false
  let requestSequence = 0
  let activeController: AbortController | null = null
  let typingTimer: ReturnType<typeof setTimeout> | undefined
  let replyTimer: ReturnType<typeof setTimeout> | undefined
  let happyTimer: ReturnType<typeof setTimeout> | undefined

  const isHidden = computed(() => isHiddenAssistantRoute(route.path))
  const currentContext = computed(() => resolveAssistantContext(route.path))

  const allArticles = computed<ResolvedAssistantArticle[]>(() =>
    ASSISTANT_ARTICLES.map((item) => ({
      id: item.id,
      contexts: item.contexts,
      chip: t(`natAssistant.articles.${item.id}.chip`),
      title: t(`natAssistant.articles.${item.id}.title`),
      answer: t(`natAssistant.articles.${item.id}.answer`),
      keywords: parseKeywords(t(`natAssistant.articles.${item.id}.keywords`)),
    })),
  )

  const contextArticles = computed(() =>
    allArticles.value.filter((article) => article.contexts.includes(currentContext.value)),
  )
  const starterArticles = computed(() => contextArticles.value.slice(0, MAX_STARTER_CHIPS))

  const greetingSub = computed(() => t(`natAssistant.contextSub.${currentContext.value}`))

  function resolveCurrentLocale(): Locale {
    return isLocale(locale.value) ? locale.value : DEFAULT_LOCALE
  }

  function cancelPendingWork() {
    clearTimeout(typingTimer)
    clearTimeout(replyTimer)
    clearTimeout(happyTimer)
    typingTimer = undefined
    replyTimer = undefined
    happyTimer = undefined
    requestSequence++
    activeController?.abort()
    activeController = null
    isTyping.value = false
  }

  function pushMessage(sender: 'user' | 'bot', text: string, title?: string) {
    messages.value.push({
      id: nextMessageId++,
      sender,
      title,
      text,
    })
  }

  function appendLocalExchange(userText: string, botText: string, botTitle?: string) {
    cancelPendingWork()
    pushMessage('user', userText)

    if (isReducedMotion) {
      pushMessage('bot', botText, botTitle)
      return
    }

    typingTimer = setTimeout(() => {
      isTyping.value = true
    }, TYPING_APPEAR_DELAY_MS)

    replyTimer = setTimeout(() => {
      isTyping.value = false
      pushMessage('bot', botText, botTitle)
      options.onHappy?.(REPLY_HAPPY_DURATION_MS)
    }, REPLY_DELAY_MS)
  }

  async function askWithOptionalAuth(
    payload: AssistantAskInput,
    signal: AbortSignal,
    loginVersion: number,
  ): Promise<AssistantAskResponse> {
    if (!authStore.isAuthenticated) {
      return assistantApi.ask(payload, { signal })
    }

    try {
      return await authorizedRequest((token) => assistantApi.ask(payload, { accessToken: token, signal }))
    } catch (error) {
      if (
        error instanceof ApiError
        && error.status === UNAUTHORIZED_STATUS
        && !signal.aborted
        && loginVersion === authStore.loginVersion
      ) {
        return assistantApi.ask(payload, { signal })
      }
      throw error
    }
  }

  function open() {
    if (isHidden.value || isOpen.value) return
    isOpen.value = true
  }

  function close() {
    if (!isOpen.value) return
    isOpen.value = false
  }

  function resetDialog() {
    cancelPendingWork()
    messages.value = []
    inputText.value = ''
  }

  function pickArticle(id: AssistantArticleId) {
    if (isTyping.value) return
    const article = allArticles.value.find((item) => item.id === id)
    if (!article) return
    appendLocalExchange(article.chip, article.answer, article.title)
  }

  async function submitQuestion() {
    if (isTyping.value) return
    const raw = inputText.value.trim()
    if (!raw) return
    inputText.value = ''

    const match = findAssistantAnswer(raw, allArticles.value, currentContext.value)
    if (match) {
      appendLocalExchange(raw, match.answer, match.title)
      return
    }

    cancelPendingWork()
    pushMessage('user', raw)

    const controller = new AbortController()
    activeController = controller
    const seq = ++requestSequence
    const loginVersion = authStore.loginVersion
    isTyping.value = true

    const payload: AssistantAskInput = {
      question: raw,
      context: currentContext.value,
      locale: resolveCurrentLocale(),
    }

    try {
      const result = await askWithOptionalAuth(payload, controller.signal, loginVersion)
      if (seq !== requestSequence || controller.signal.aborted) return
      activeController = null
      isTyping.value = false
      pushMessage('bot', result.answer)
      if (!isReducedMotion) {
        options.onHappy?.(REPLY_HAPPY_DURATION_MS)
      }
    } catch (error) {
      if (seq !== requestSequence || controller.signal.aborted) return
      activeController = null
      isTyping.value = false

      if (error instanceof ApiError && error.status === RATE_LIMIT_STATUS) {
        const key = authStore.isAuthenticated ? 'natAssistant.rateLimitTeacher' : 'natAssistant.rateLimitGuest'
        pushMessage('bot', t(key))
        return
      }

      if (error instanceof ApiError && error.status === GUEST_AI_DISABLED_STATUS) {
        pushMessage('bot', t('natAssistant.guestLocalOnly'))
        return
      }
      if (error instanceof ApiError && error.status === TIMEOUT_STATUS) {
        pushMessage('bot', t('natAssistant.timedOut'))
        return
      }
      if (error instanceof ApiError && error.status === SERVICE_UNAVAILABLE_STATUS && error.retryAfterSeconds !== null) {
        pushMessage('bot', t('natAssistant.busy'))
        return
      }
      pushMessage('bot', t('natAssistant.unavailableAnswer'))
    }
  }

  watch(
    () => authStore.loginVersion,
    () => {
      close()
      resetDialog()
    },
    { flush: 'sync' },
  )

  watch(
    isOpen,
    (opened) => {
      if (!opened) {
        cancelPendingWork()
        return
      }
      if (isHidden.value) {
        isOpen.value = false
        return
      }
      if (!isReducedMotion) {
        clearTimeout(happyTimer)
        happyTimer = setTimeout(() => {
          options.onHappy?.(OPEN_HAPPY_DURATION_MS)
        }, OPEN_HAPPY_DELAY_MS)
      }
    },
    { flush: 'sync' },
  )

  watch(
    () => route.fullPath,
    () => {
      close()
      resetDialog()
    },
  )

  onMounted(() => {
    isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  onBeforeUnmount(() => {
    cancelPendingWork()
    isOpen.value = false
    isLauncherHighlighted.value = false
  })

  return {
    isHidden,
    isOpen,
    isLauncherHighlighted,
    isTyping,
    inputText,
    messages,
    currentContext,
    contextArticles,
    starterArticles,
    greetingSub,
    open,
    close,
    resetDialog,
    pickArticle,
    submitQuestion,
  }
}
