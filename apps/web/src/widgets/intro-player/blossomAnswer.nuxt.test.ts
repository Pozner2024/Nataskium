import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { usePlayerMove, usePlayerResult, usePlayerSound } from '@/features/play-session'
import { IntroPlayer } from '@/widgets/intro-player'

const petals = vi.hoisted(() => ({ drop: vi.fn() }))

vi.mock('@/entities/intro-theme', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/entities/intro-theme')>(),
  createIntroSound: () => null,
  IntroTheme: defineComponent({
    setup(_props, { expose }) {
      expose({ play: () => Promise.resolve(), skip: () => {} })
      return () => h('div')
    },
  }),
  BlossomPetals: defineComponent({
    setup(_props, { expose }) {
      expose({ drop: petals.drop })
      return () => h('i', { class: 'petals' })
    },
  }),
  BlossomGust: defineComponent({ setup: () => () => h('i', { class: 'gust' }) }),
}))

const LABELS = {
  typeLabel: 'Викторина', title: 'Растения', hint: 'Выберите ответ', startLabel: 'Начать', skipLabel: 'Пропустить',
  enterFullscreenLabel: 'На весь экран', exitFullscreenLabel: 'Выйти', unmuteLabel: 'Включить звук', muteLabel: 'Выключить звук', scrollDownLabel: 'Вниз',
}

const Game = defineComponent({
  setup() {
    const playSound = usePlayerSound()
    const onMove = usePlayerMove()
    const isFinished = ref(false)
    usePlayerResult(() => isFinished.value)
    return () => [
      h('button', { class: 'select', onClick: () => playSound('select') }),
      h('button', { class: 'correct', onClick: () => playSound('correct') }),
      h('button', { class: 'move', onClick: onMove }),
      h('button', { class: 'toggle-result', onClick: () => { isFinished.value = !isFinished.value } }),
    ]
  },
})

async function mountGame(introTheme: string, isReduced = false) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: isReduced } as MediaQueryList)
  const wrapper = await mountSuspended(IntroPlayer, { props: { ...LABELS, introTheme, skippable: true }, slots: { default: () => h(Game) } })
  await wrapper.get('.intro-player__skip').trigger('click')
  return wrapper
}

describe('IntroPlayer: лепестки «Цветения»', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    petals.drop.mockReset()
  })

  it('один ответ — один лепесток, проверка второго не добавляет', async () => {
    const wrapper = await mountGame('blossom')
    await wrapper.get('.select').trigger('click')
    await wrapper.get('.correct').trigger('click')
    expect(petals.drop).toHaveBeenCalledOnce()
  })

  it('«Расставь по порядку»: лепесток на каждую перестановку', async () => {
    const wrapper = await mountGame('blossom')
    await wrapper.get('.move').trigger('click')
    await wrapper.get('.move').trigger('click')
    expect(petals.drop).toHaveBeenCalledTimes(2)
  })

  it('порыв — только с результатом и заново после повторного прохождения', async () => {
    const wrapper = await mountGame('blossom')
    expect(wrapper.find('.gust').exists()).toBe(false)
    for (const isShown of [true, false, true]) {
      await wrapper.get('.toggle-result').trigger('click')
      expect(wrapper.find('.gust').exists()).toBe(isShown)
      expect(wrapper.classes('intro-player--blossom-result')).toBe(isShown)
    }
  })

  it('при reduced motion лепесток не падает', async () => {
    const wrapper = await mountGame('blossom', true)
    await wrapper.get('.select').trigger('click')
    expect(petals.drop).not.toHaveBeenCalled()
  })

  it('у других тем лепестков и порыва нет', async () => {
    const wrapper = await mountGame('cube')
    await wrapper.get('.select').trigger('click')
    await wrapper.get('.toggle-result').trigger('click')
    expect(wrapper.find('.petals').exists()).toBe(false)
    expect(wrapper.find('.gust').exists()).toBe(false)
  })
})
