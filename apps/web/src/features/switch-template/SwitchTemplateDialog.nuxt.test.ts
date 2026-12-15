import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { quizApi } from '@/entities/quiz'
import { ApiError, type PlayAuthorize } from '@/shared'
import { SwitchTemplateDialog } from './index'

const ACTIVITY = { id: '11111111-1111-4111-8111-111111111111', title: 'Столицы', type: 'quiz' as const }
const mounted: { unmount: () => void }[] = []

function makeAuthorize(token = 'access-1'): PlayAuthorize {
  return (run) => run(token)
}

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.restoreAllMocks()
})

describe('SwitchTemplateDialog', () => {
  it('загружает совместимые шаблоны, показывает partialNote и noGradeNote для flippairs, конвертирует и эмитит converted', async () => {
    const authorize = makeAuthorize()
    const listSpy = vi.spyOn(quizApi, 'getCompatibleTemplates').mockResolvedValueOnce({
      compatibleTemplates: ['matching', 'flippairs'],
      details: [
        { type: 'matching', keptCount: 10, totalCount: 15 },
        { type: 'flippairs', keptCount: 15, totalCount: 15 },
      ],
    })
    const convertSpy = vi
      .spyOn(quizApi, 'convert')
      .mockResolvedValueOnce({ quizId: '22222222-2222-4222-8222-222222222222', type: 'matching' })

    const wrapper = await mountSuspended(SwitchTemplateDialog, {
      props: { open: false, activity: ACTIVITY, authorize },
      attachTo: document.body,
    })
    mounted.push(wrapper)

    await wrapper.setProps({ open: true })
    await flushPromises()

    expect(listSpy).toHaveBeenCalledWith(ACTIVITY.id, 'access-1')
    const options = wrapper.findAll('.switch-template-dialog__option')
    expect(options).toHaveLength(2)
    expect(options[0]!.text()).toContain('10')
    expect(options[0]!.text()).toContain('15')
    expect(options[1]!.find('.switch-template-dialog__meta').exists()).toBe(true)

    await options[0]!.trigger('click')
    await flushPromises()

    expect(convertSpy).toHaveBeenCalledWith(ACTIVITY.id, 'matching', 'access-1')
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('converted')?.[0]).toEqual([
      { quizId: '22222222-2222-4222-8222-222222222222', type: 'matching' },
    ])
  })

  it('отображает пустое состояние и ошибку загрузки', async () => {
    const authorize = makeAuthorize()
    vi.spyOn(quizApi, 'getCompatibleTemplates')
      .mockResolvedValueOnce({ compatibleTemplates: [], details: [] })
      .mockRejectedValueOnce(new Error('network'))

    const wrapper = await mountSuspended(SwitchTemplateDialog, {
      props: { open: false, activity: ACTIVITY, authorize },
      attachTo: document.body,
    })
    mounted.push(wrapper)

    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(wrapper.find('.switch-template-dialog__empty').exists()).toBe(true)
    expect(wrapper.find('.switch-template-dialog__option').exists()).toBe(false)

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(wrapper.get('.switch-template-dialog__empty').attributes('role')).toBe('alert')
  })

  it('показывает role="alert" при ошибках 409 и 503 во время конвертации', async () => {
    const authorize = makeAuthorize()
    vi.spyOn(quizApi, 'getCompatibleTemplates').mockResolvedValueOnce({
      compatibleTemplates: ['shortanswer'],
      details: [{ type: 'shortanswer', keptCount: 3, totalCount: 3 }],
    })
    vi.spyOn(quizApi, 'convert')
      .mockRejectedValueOnce(new ApiError(409))
      .mockRejectedValueOnce(new ApiError(503))

    const wrapper = await mountSuspended(SwitchTemplateDialog, {
      props: { open: false, activity: ACTIVITY, authorize },
      attachTo: document.body,
    })
    mounted.push(wrapper)

    await wrapper.setProps({ open: true })
    await flushPromises()

    await wrapper.get('.switch-template-dialog__option').trigger('click')
    await flushPromises()
    expect(wrapper.get('.switch-template-dialog__error').attributes('role')).toBe('alert')
    expect(wrapper.get('.switch-template-dialog__error').text()).toContain('100')

    await wrapper.get('.switch-template-dialog__option').trigger('click')
    await flushPromises()
    expect(wrapper.get('.switch-template-dialog__error').text().length).toBeGreaterThan(0)
    expect(wrapper.emitted('converted')).toBeUndefined()
  })

  it('игнорирует устаревший ответ convert, если диалог закрыли до завершения запроса', async () => {
    const authorize = makeAuthorize()
    vi.spyOn(quizApi, 'getCompatibleTemplates').mockResolvedValueOnce({
      compatibleTemplates: ['matching'],
      details: [{ type: 'matching', keptCount: 3, totalCount: 3 }],
    })
    let resolveConvert!: (value: { quizId: string; type: 'matching' }) => void
    vi.spyOn(quizApi, 'convert').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveConvert = resolve
        }),
    )

    const wrapper = await mountSuspended(SwitchTemplateDialog, {
      props: { open: false, activity: ACTIVITY, authorize },
      attachTo: document.body,
    })
    mounted.push(wrapper)

    await wrapper.setProps({ open: true })
    await flushPromises()

    await wrapper.get('.switch-template-dialog__option').trigger('click')
    await wrapper.setProps({ open: false })
    resolveConvert({ quizId: '33333333-3333-4333-8333-333333333333', type: 'matching' })
    await flushPromises()

    expect(wrapper.emitted('converted')).toBeUndefined()
  })
})
