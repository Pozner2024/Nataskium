import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import DeleteAccount from './DeleteAccount.vue'

const mounted: { unmount: () => void }[] = []

function attachDialog(wrapper: { unmount: () => void }) {
  mounted.push(wrapper)
}

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

describe('DeleteAccount', () => {
  it('открывает диалог, отправляет пароль через confirm и очищает поле при закрытии', async () => {
    const wrapper = await mountSuspended(DeleteAccount, {
      props: { hasPassword: true },
    })
    attachDialog(wrapper)

    const dialog = wrapper.find<HTMLDialogElement>('dialog')
    expect(dialog.attributes('open')).toBeUndefined()

    await wrapper.find('.delete-account__open').trigger('click')
    await nextTick()
    expect(dialog.attributes('open')).toBeDefined()

    const input = wrapper.find<HTMLInputElement>('input[type="password"]')
    expect(input.exists()).toBe(true)
    await input.setValue('secret123')
    await wrapper.find('.delete-account__form').trigger('submit')

    expect(wrapper.emitted('confirm')).toEqual([['secret123']])

    // Закрытие диалога должно очистить введённый пароль
    await wrapper.find('.delete-account__cancel').trigger('click')
    await nextTick()
    expect(dialog.attributes('open')).toBeUndefined()

    await wrapper.find('.delete-account__open').trigger('click')
    await nextTick()
    expect(wrapper.find<HTMLInputElement>('input[type="password"]').element.value).toBe('')
  })

  it('показывает состояние загрузки и ошибку пароля при hasPassword: true', async () => {
    const wrapper = await mountSuspended(DeleteAccount, {
      props: { open: true, hasPassword: true, isLoading: true, error: 'Неверный пароль' },
    })
    attachDialog(wrapper)

    expect(wrapper.find('.delete-account__form').attributes('aria-busy')).toBe('true')
    expect(wrapper.find('.delete-account__confirm').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Неверный пароль')
    const autofocus = wrapper.find('.delete-account__cancel').attributes('autofocus')
    expect(autofocus === undefined || autofocus === 'false').toBe(true)
  })

  it('для Google-аккаунта (hasPassword: false) скрывает поле пароля, ставит autofocus на «Отмена», показывает role="alert" и шлёт confirmGoogle', async () => {
    const wrapper = await mountSuspended(DeleteAccount, {
      props: { open: true, hasPassword: false, error: 'Не удалось подтвердить вход' },
    })
    attachDialog(wrapper)

    expect(wrapper.find('input[type="password"]').exists()).toBe(false)
    const autofocus = wrapper.find('.delete-account__cancel').attributes('autofocus')
    expect(autofocus === '' || autofocus === 'true').toBe(true)

    const alert = wrapper.find('.delete-account__error')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.text()).toBe('Не удалось подтвердить вход')

    await wrapper.find('.delete-account__confirm').trigger('click')
    expect(wrapper.emitted('confirmGoogle')).toEqual([[]])
    expect(wrapper.emitted('confirm')).toBeUndefined()
  })
})
