import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { clearNuxtState, useRouter, useState } from '#imports'
import { AppFooter } from '@/widgets/app-footer'

const SERVER_YEAR = 1999
const FOOTER_ROWS = [
  ['Главная', '/'],
  ['Библиотека заданий', '/library'],
  ['Тарифные планы', '/pricing'],
  ['Войти', '/auth/login'],
  ['Зарегистрироваться', '/auth/register'],
  ['Как начать', '/#how-to-start-title'],
  ['Вопросы и ответы', '/faq'],
  ['Центр помощи', '/help'],
  ['Связаться: hello@nataskium.com', 'mailto:hello@nataskium.com'],
  ['Создано Натальей Позняк', '/author'],
  ['Политика конфиденциальности', '/privacy'],
  ['Условия возврата', '/refund'],
]

let wrapper: VueWrapper

afterEach(() => {
  wrapper.unmount()
  clearNuxtState('footer-year')
})

describe('AppFooter', () => {
  it('показывает ссылки трёх разделов, внутренние адреса есть в роутере', async () => {
    wrapper = await mountSuspended(AppFooter)

    const rows = wrapper.findAll('.footer-nav a')
    expect(wrapper.findAll('.footer-nav__title').map(title => title.text())).toEqual(['Навигация', 'Поддержка', 'О проекте'])
    expect(rows.map(row => [row.text(), row.attributes('href')])).toEqual(FOOTER_ROWS)
    expect(rows.every(row => row.classes('footer-nav__link'))).toBe(true)
    const router = useRouter()
    const hrefs = rows.map(row => row.attributes('href')!)
    expect(hrefs.filter(href => !href.startsWith('mailto:')).every(href => router.resolve(href).matched.length > 0)).toBe(true)
    expect(wrapper.findAll('.footer-nav nav').map(nav => nav.attributes('aria-labelledby'))).toEqual([
      'footer-nav-navigation',
      'footer-nav-support',
      'footer-nav-about',
    ])
  })

  it('на английском: заголовки, строки и адреса с префиксом /en', async () => {
    wrapper = await mountSuspended(AppFooter, { route: '/en' })

    expect(wrapper.findAll('.footer-nav__title').map(title => title.text())).toEqual(['Navigation', 'Support', 'About'])
    const rows = wrapper.findAll('.footer-nav a')
    expect(rows.map(row => [row.text(), row.attributes('href')])).toEqual([
      ['Home', '/en'],
      ['Activity library', '/en/library'],
      ['Pricing plans', '/en/pricing'],
      ['Sign in', '/en/auth/login'],
      ['Sign up', '/en/auth/register'],
      ['How to start', '/en#how-to-start-title'],
      ['FAQ', '/en/faq'],
      ['Help center', '/en/help'],
      ['Contact: hello@nataskium.com', 'mailto:hello@nataskium.com'],
      ['Created by Natallia Pazniak', '/en/author'],
      ['Privacy policy', '/en/privacy'],
      ['Refund policy', '/en/refund'],
    ])
    expect(wrapper.find('.app-footer__logo').attributes('href')).toBe('/en')
  })

  it.each([
    ['/de', 'So fangen Sie an'],
    ['/fr', 'Comment commencer'],
  ])('на %s инструкция ведёт на главную того же языка', async (route, label) => {
    wrapper = await mountSuspended(AppFooter, { route })

    const guide = wrapper.get('[aria-labelledby="footer-nav-support"] a')
    expect([guide.text(), guide.attributes('href')]).toEqual([label, `${route}#how-to-start-title`])
  })

  it('выводит текущий год', async () => {
    wrapper = await mountSuspended(AppFooter)

    expect(wrapper.find('.app-footer__copyright').text()).toBe(`© ${new Date().getFullYear()}`)
  })

  it('берёт год, с которым страницу отрисовал сервер', async () => {
    useState('footer-year').value = SERVER_YEAR

    wrapper = await mountSuspended(AppFooter)

    expect(wrapper.find('.app-footer__copyright').text()).toBe(`© ${SERVER_YEAR}`)
  })
})
