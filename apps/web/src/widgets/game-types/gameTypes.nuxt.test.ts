import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { GameTypes } from '@/widgets/game-types'

let wrapper: VueWrapper

afterEach(() => {
  wrapper.unmount()
})

describe('GameTypes', () => {
  it('заголовок, подзаголовок, шесть основных типов и раскрытие кнопкой «Больше шаблонов» / «Меньше»', async () => {
    wrapper = await mountSuspended(GameTypes)

    expect(wrapper.get('h2').text()).toBe('Познакомьтесь с шаблонами наших заданий')
    expect(wrapper.get('.game-types__subtitle').text()).toBe(
      'Нажмите на игру: расскажем, как она устроена, и приведём примеры готовых заданий.',
    )
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/games/quiz',
      '/games/crossword',
      '/games/word-search',
      '/games/matching',
      '/games/true-false',
      '/games/fill-blanks',
    ])

    const toggle = wrapper.get('button.game-types__more')
    expect(toggle.text()).toBe('Больше шаблонов')
    await toggle.trigger('click')
    expect(toggle.text()).toBe('Меньше')
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/games/rank-order')

    await toggle.trigger('click')
    expect(toggle.text()).toBe('Больше шаблонов')
    expect(wrapper.findAll('a')).toHaveLength(6)
  })

  it('на английском: заголовок и адреса с префиксом /en', async () => {
    wrapper = await mountSuspended(GameTypes, { route: '/en' })

    expect(wrapper.get('h2').text()).toBe('Explore our activity templates')
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'))
    expect(hrefs).toEqual([
      '/en/games/quiz',
      '/en/games/crossword',
      '/en/games/word-search',
      '/en/games/matching',
      '/en/games/true-false',
      '/en/games/fill-blanks',
    ])
  })
})
