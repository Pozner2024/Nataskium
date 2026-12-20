import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import ChangePasswordForm from './ChangePasswordForm.vue'

const mounted: { unmount: () => void }[] = []

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
})

describe('ChangePasswordForm', () => {
  it('отправляет введённые пароли через submit и очищает поля при isDone: true', async () => {
    const wrapper = await mountSuspended(ChangePasswordForm)
    mounted.push(wrapper)

    const inputs = wrapper.findAll<HTMLInputElement>('input[type="password"]')
    expect(inputs).toHaveLength(2)

    await inputs[0]!.setValue('old-pass')
    await inputs[1]!.setValue('new-pass')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toEqual([
      [{ currentPassword: 'old-pass', newPassword: 'new-pass' }],
    ])

    await wrapper.setProps({ isDone: true })
    expect(inputs[0]!.element.value).toBe('')
    expect(inputs[1]!.element.value).toBe('')
    expect(wrapper.find('.change-password-form__message--done').exists()).toBe(true)
  })

  it('показывает ошибки формы и полей, а при isLoading выставляет aria-busy и блокирует кнопку', async () => {
    const wrapper = await mountSuspended(ChangePasswordForm, {
      props: {
        isLoading: true,
        isDone: true,
        formError: 'Слишком много попыток',
        fieldErrors: {
          currentPassword: 'Неверный текущий пароль',
          newPassword: 'Пароль слишком короткий',
        },
      },
    })
    mounted.push(wrapper)

    expect(wrapper.find('form').attributes('aria-busy')).toBe('true')
    expect(wrapper.find('.change-password-form__submit').attributes('disabled')).toBeDefined()

    const errorMessage = wrapper.find('.change-password-form__message--error')
    expect(errorMessage.exists()).toBe(true)
    expect(errorMessage.text()).toContain('Слишком много попыток')
    expect(wrapper.find('.change-password-form__message--done').exists()).toBe(false)
    expect(wrapper.text()).toContain('Неверный текущий пароль')
    expect(wrapper.text()).toContain('Пароль слишком короткий')
  })
})
