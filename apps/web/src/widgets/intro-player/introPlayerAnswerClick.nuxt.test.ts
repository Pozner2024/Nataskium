import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { IntroPlayer } from '@/widgets/intro-player'

const gust = vi.hoisted(() => ({ play: vi.fn() }))

vi.mock('./SandGust.vue', () => ({
  default: {
    setup(_props: unknown, { expose }: { expose: (exposed: object) => void }) {
      expose({ play: gust.play })
      return () => null
    },
  },
}))

const LABELS = {
  typeLabel: 'Поиск слов', title: 'Реки', hint: '', startLabel: 'Начать', skipLabel: 'Пропустить заставку',
  enterFullscreenLabel: 'На весь экран', exitFullscreenLabel: 'Выйти', unmuteLabel: 'Включить звук', muteLabel: 'Выключить звук', scrollDownLabel: 'Вниз',
}
const Game = defineComponent(() => () => [
  h('button', { 'class': 'answer', 'aria-pressed': 'false' }, 'А'),
  h('button', { 'class': 'view', 'aria-pressed': 'false', 'data-view-control': '' }, 'Крупные клетки'),
])

afterEach(() => vi.restoreAllMocks())

describe('порыв песка в ответ на нажатие', () => {
  it('выбор ответа поднимает песок, кнопка вида — нет', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList)
    const wrapper = await mountSuspended(IntroPlayer, { props: { ...LABELS, intro: false, introTheme: 'sands-of-time' }, slots: { default: () => h(Game) } })
    await wrapper.get('.view').trigger('click')
    expect(gust.play).not.toHaveBeenCalled()
    await wrapper.get('.answer').trigger('click')
    expect(gust.play).toHaveBeenCalledOnce()
    wrapper.unmount()
  })
})
