import { introThemeKeySchema } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { IntroPlayer } from '@/widgets/intro-player'

vi.mock('@/entities/intro-theme', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/entities/intro-theme')>(),
  createIntroSound: () => null,
  IntroTheme: defineComponent({ setup: () => () => h('div') }),
}))

const LABELS = {
  typeLabel: 'Викторина', title: 'Растения', hint: 'Выберите ответ', startLabel: 'Начать', skipLabel: 'Пропустить',
  enterFullscreenLabel: 'На весь экран', exitFullscreenLabel: 'Выйти', unmuteLabel: 'Включить звук', muteLabel: 'Выключить звук', scrollDownLabel: 'Вниз',
}

describe('IntroPlayer: кнопка «Пройти ещё раз»', () => {
  it.each(introThemeKeySchema.options)('%s: того же цвета, что «Начать» на обложке', async (introTheme) => {
    const wrapper = await mountSuspended(IntroPlayer, { props: { ...LABELS, introTheme } })
    const player = (wrapper.get('.intro-player').element as HTMLElement).style
    const cover = (wrapper.get('.intro-player__console').element as HTMLElement).style
    expect(player.getPropertyValue('--g-action')).toBe(cover.getPropertyValue('--cover-button'))
    expect(player.getPropertyValue('--g-action-text')).toBe(cover.getPropertyValue('--cover-button-text'))
  })
})
