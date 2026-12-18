import type { AiGenerateInput, AiGenerateResponse } from '@nataskium/shared/schemas'
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from '#imports'
import { ApiError, NETWORK_ERROR_STATUS } from '@/shared'
import { aiApi } from './aiApi'
import type { AiAuthorizedRunner } from './types'

const BAD_REQUEST_STATUS = 400
const RATE_LIMITED_STATUS = 429
const NOT_IMPLEMENTED_STATUS = 501
const BAD_GATEWAY_STATUS = 502
const SERVICE_UNAVAILABLE_STATUS = 503
const TIMEOUT_STATUS = 504

export function useAiGenerate(runAuthorized: AiAuthorizedRunner) {
  const { t } = useI18n()
  const isGenerating = ref(false)
  const errorMessage = ref('')
  let controller: AbortController | null = null

  function clearError(): void {
    errorMessage.value = ''
  }

  function mapError(error: unknown): string {
    if (!(error instanceof ApiError)) return t('aiForm.errors.network')
    if (error.status === BAD_REQUEST_STATUS) return t('aiForm.errors.invalidInput')
    if (error.status === RATE_LIMITED_STATUS) return t('aiForm.errors.rateLimited')
    if (error.status === NOT_IMPLEMENTED_STATUS) return t('aiForm.errors.unsupportedKind')
    if (error.status === TIMEOUT_STATUS) return t('aiForm.errors.timedOut')
    if (error.status === BAD_GATEWAY_STATUS) return t('aiForm.errors.invalidOutput')
    if (error.status === SERVICE_UNAVAILABLE_STATUS) {
      return error.retryAfterSeconds !== null ? t('aiForm.errors.busy') : t('aiForm.errors.unavailable')
    }
    if (error.status === NETWORK_ERROR_STATUS) return t('aiForm.errors.network')
    return t('aiForm.errors.unavailable')
  }

  async function generate(input: AiGenerateInput): Promise<AiGenerateResponse | null> {
    if (isGenerating.value) return null
    errorMessage.value = ''
    isGenerating.value = true
    const current = new AbortController()
    controller = current

    try {
      return await runAuthorized((accessToken) => aiApi.generate(input, accessToken, current.signal))
    } catch (error) {
      if (current.signal.aborted) return null
      errorMessage.value = mapError(error)
      return null
    } finally {
      if (controller === current) controller = null
      isGenerating.value = false
    }
  }

  onBeforeUnmount(() => {
    controller?.abort()
    controller = null
  })

  return { isGenerating, errorMessage, clearError, generate }
}
