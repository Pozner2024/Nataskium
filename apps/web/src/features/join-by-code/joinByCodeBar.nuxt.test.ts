import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import JoinByCodeBar from './JoinByCodeBar.vue'

describe('JoinByCodeBar', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('показывает ошибку валидации при слишком коротком коде и не шлёт запрос', async () => {
    const resolveSpy = vi.spyOn(playApi, 'resolveCode')
    const wrapper = await mountSuspended(JoinByCodeBar)

    await wrapper.find('input').setValue('123')
    await wrapper.find('form').trigger('submit')

    expect(resolveSpy).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('нормализует пробелы и дефисы и отправляет чистый код в API', async () => {
    const token = 'A'.repeat(22)
    const resolveSpy = vi.spyOn(playApi, 'resolveCode').mockResolvedValue({ shareToken: token })
    const wrapper = await mountSuspended(JoinByCodeBar)

    await wrapper.find('input').setValue(' 10-08 ')
    await wrapper.find('form').trigger('submit')

    expect(resolveSpy).toHaveBeenCalledWith('1008')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('показывает понятную ошибку при 404 и 429', async () => {
    vi.spyOn(playApi, 'resolveCode')
      .mockRejectedValueOnce(new ApiError(404))
      .mockRejectedValueOnce(new ApiError(429))

    const wrapper = await mountSuspended(JoinByCodeBar)

    await wrapper.find('input').setValue('9999')
    await wrapper.find('form').trigger('submit')
    const notFoundText = wrapper.find('[role="alert"]').text()
    expect(notFoundText).toBeTruthy()

    await wrapper.find('input').setValue('9998')
    await wrapper.find('form').trigger('submit')
    const rateLimitedText = wrapper.find('[role="alert"]').text()
    expect(rateLimitedText).toBeTruthy()
    expect(rateLimitedText).not.toBe(notFoundText)
  })

  it('сообщает о принятом коде, а при ошибке молчит', async () => {
    vi.spyOn(playApi, 'resolveCode')
      .mockRejectedValueOnce(new ApiError(404))
      .mockResolvedValueOnce({ shareToken: 'A'.repeat(22) })
    const wrapper = await mountSuspended(JoinByCodeBar, { props: { inMenu: true } })

    await wrapper.find('input').setValue('9999')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))
    expect(wrapper.emitted('resolved')).toBeUndefined()

    await wrapper.find('input').setValue('1008')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('resolved')).toHaveLength(1))
  })
})
