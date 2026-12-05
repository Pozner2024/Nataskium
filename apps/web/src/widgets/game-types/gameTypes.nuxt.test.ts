import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { GameTypes } from '@/widgets/game-types'

let wrapper: VueWrapper

afterEach(() => {
  wrapper.unmount()
})

describe('GameTypes', () => {
  it('заголовок, подзаголовок, три основных типа и раскрытие кнопкой «Больше шаблонов» / «Меньше»', async () => {
    wrapper = await mountSuspended(GameTypes)

    expect(wrapper.get('h2').text()).toBe('Познакомьтесь с нашими играми')
    expect(wrapper.get('.game-types__subtitle').text()).toBe(
      'Нажмите на игру: покажем, как она устроена, и примеры готовых заданий.',
    )
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/games/quiz',
      '/games/crossword',
      '/games/word-search',
    ])

    const toggle = wrapper.get('button.game-types__more')
    expect(toggle.text()).toBe('Больше шаблонов')
    await toggle.trigger('click')
    expect(toggle.text()).toBe('Меньше')
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/games/rank-order')

    await toggle.trigger('click')
    expect(toggle.text()).toBe('Больше шаблонов')
    expect(wrapper.findAll('a')).toHaveLength(3)
  })

  it('на английском: заголовок и адреса с префиксом /en', async () => {
    wrapper = await mountSuspended(GameTypes, { route: '/en' })

    expect(wrapper.get('h2').text()).toBe('Get to know our games')
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'))
    expect(hrefs).toEqual(['/en/games/quiz', '/en/games/crossword', '/en/games/word-search'])
  })
})
