import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import IntroThemePreview from './IntroThemePreview.vue'

// Бейдж, название и кнопка
const COVER_PARTS = 3

describe('IntroThemePreview', () => {
  it('без содержимого — картинка стиля и мини-обложка, отметка только у выбранного', async () => {
    const wrapper = await mountSuspended(IntroThemePreview, { props: { tone: 'dark', themeKey: 'cube' } })

    expect(wrapper.get('.intro-theme-preview__image').attributes('src')).toContain('cube/thumb')
    expect(wrapper.findAll('.intro-theme-preview__cover i')).toHaveLength(COVER_PARTS)
    expect(wrapper.find('.intro-theme-preview__check').exists()).toBe(false)
    await wrapper.setProps({ selected: true })
    expect(wrapper.find('.intro-theme-preview__check').exists()).toBe(true)
    expect(wrapper.get('.intro-theme-preview').attributes('aria-hidden')).toBe('true')
  })

  it('содержимое встаёт в карточку вместо полосок, рамка и точки остаются', async () => {
    const wrapper = await mountSuspended(IntroThemePreview, {
      props: { tone: 'light' },
      slots: { default: () => h('b', { class: 'content' }, 'Вопрос') },
    })

    expect(wrapper.find('.intro-theme-preview__card .content').exists()).toBe(true)
    expect(wrapper.find('.intro-theme-preview__question').exists()).toBe(false)
    expect(wrapper.find('.intro-theme-preview__options').exists()).toBe(false)
    expect(wrapper.find('.intro-theme-preview__dots').exists()).toBe(true)
    expect(wrapper.get('.intro-theme-preview').attributes('aria-hidden')).toBe('true')
  })
})
