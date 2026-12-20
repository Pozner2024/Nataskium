import { ACTIVITY_KINDS } from '@nataskium/shared/schemas'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import ActivitySettings from './ActivitySettings.vue'

const settings = {
  showAnswers: false,
  gradingScale: null,
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
} as const

describe('Видимость в библиотеке', () => {
  it.each(ACTIVITY_KINDS)('%s — галочка доступна независимо от оценивания', async (kind) => {
    const wrapper = await mountSuspended(ActivitySettings, { props: { settings, kind, disabled: false } })
    try {
      const field = wrapper.get<HTMLInputElement>('.library-visibility input')
      expect(field.element.checked).toBe(false)
      expect(wrapper.get('.library-visibility label').text()).toBe('Не показывать задание в библиотеке')
      expect(wrapper.get('.library-visibility__hint').attributes('id')).toBe(field.attributes('aria-describedby'))
      await field.setValue(true)
      await wrapper.setProps({ settings: { ...settings, hiddenFromLibrary: true } })
      expect(field.element.checked).toBe(true)
      await field.setValue(false)
      expect(wrapper.emitted('update')).toEqual([[{ hiddenFromLibrary: true }], [{ hiddenFromLibrary: false }]])
      await wrapper.setProps({ disabled: true })
      expect(field.element.disabled).toBe(true)
    } finally {
      wrapper.unmount()
    }
  })
})
