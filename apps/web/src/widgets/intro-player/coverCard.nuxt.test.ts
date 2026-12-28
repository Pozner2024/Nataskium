import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CoverCard from './CoverCard.vue'

const PROPS = {
  introTheme: 'cube' as string | null,
  typeLabel: 'Викторина',
  title: 'Столицы Европы',
  hint: '10 вопросов',
  startLabel: 'Начать',
  rulesLabel: 'Как играть',
  hasRules: true,
}

function mountCard(props: Partial<typeof PROPS> = {}) {
  return mountSuspended(CoverCard, { props: { ...PROPS, ...props } })
}

describe('CoverCard', () => {
  it('берёт цвета темы, карточка полупрозрачная', async () => {
    const card = (await mountCard()).get('.intro-player__console')
    expect((card.element as HTMLElement).style.getPropertyValue('--cover-button')).toBe('#ffc65c')
    expect(card.classes()).not.toContain('intro-player__console--scrim')
  })

  it('без темы — цвета по умолчанию и плотная подложка: кадр ролика заранее не известен', async () => {
    const card = (await mountCard({ introTheme: null })).get('.intro-player__console')
    expect((card.element as HTMLElement).style.getPropertyValue('--cover-button')).toBe('#7cc858')
    expect(card.classes()).toContain('intro-player__console--scrim')
  })

  it('каркас одинаков у всех тем: тип, название, подсказка, без точек окна', async () => {
    for (const introTheme of ['beyond-the-page', 'nataskium-night', 'stereometry', null]) {
      const wrapper = await mountCard({ introTheme })
      expect(wrapper.get('.intro-player__type').text()).toBe('Викторина')
      expect(wrapper.get('.intro-player__title').text()).toBe('Столицы Европы')
      expect(wrapper.get('.intro-player__hint').text()).toBe('10 вопросов')
      expect(wrapper.findAll('.intro-player__start-button svg')).toHaveLength(1)
      expect(wrapper.find('.intro-player__start-arrow').exists()).toBe(true)
      expect(wrapper.find('.intro-player__dots').exists()).toBe(false)
    }
  })

  it('«Начать» и «Как играть» сообщают о нажатии', async () => {
    const wrapper = await mountCard()
    await wrapper.get('.intro-player__start-button').trigger('click')
    await wrapper.get('.intro-player__rules-link').trigger('click')
    expect(wrapper.emitted('start')).toHaveLength(1)
    expect(wrapper.emitted('rules')).toHaveLength(1)
  })

  it('без правил ссылки «Как играть» нет', async () => {
    const wrapper = await mountCard({ hasRules: false })
    expect(wrapper.find('.intro-player__rules-link').exists()).toBe(false)
  })
})
