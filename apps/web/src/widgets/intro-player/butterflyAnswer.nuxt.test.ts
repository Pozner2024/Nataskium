import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { usePlayerMove, usePlayerSound } from '@/features/play-session'
import { IntroPlayer } from '@/widgets/intro-player'

const scene = vi.hoisted(() => ({ answer: vi.fn() }))

vi.mock('@/entities/intro-theme', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/entities/intro-theme')>(),
  createIntroSound: () => null,
  IntroTheme: defineComponent({
    setup(_props, { expose }) {
      expose({ play: () => Promise.resolve(), skip: () => {}, answer: scene.answer })
      return () => h('div')
    },
  }),
}))

const LABELS = {
  typeLabel: 'Викторина', title: 'Бабочки', hint: 'Выберите ответ', startLabel: 'Начать', skipLabel: 'Пропустить',
  enterFullscreenLabel: 'На весь экран', exitFullscreenLabel: 'Выйти', unmuteLabel: 'Включить звук', muteLabel: 'Выключить звук', scrollDownLabel: 'Вниз',
}

// Игра сообщает о выборе через общий звук, как настоящие игры: у кнопок нет ничего особенного для темы
const Game = defineComponent({
  setup() {
    const playSound = usePlayerSound()
    return () => (['select', 'correct', 'wrong'] as const).map(name => h('button', { class: name, onClick: () => playSound(name) }, name))
  },
})

// «Расставь по порядку»: игрового звука нет, о перестановке игра сообщает сама
const OrderGame = defineComponent({
  setup() {
    const onMove = usePlayerMove()
    return () => h('button', { class: 'move', onClick: onMove })
  },
})

function pairs(isLocked = false) {
  return h('div', { class: ['flip-pairs-board__grid', { 'flip-pairs-board__grid--locked': isLocked }] }, [
    h('button', { class: 'closed', 'aria-pressed': 'false' }, [h('span', { class: 'back' })]),
    h('button', { class: 'open', 'aria-pressed': 'true' }),
    h('button', { class: 'matched', 'aria-pressed': 'false', disabled: true }),
  ])
}

async function mountGame(introTheme: string, { reducedMotion = false, muted = false, game = () => h(Game) } = {}) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reducedMotion } as MediaQueryList)
  const wrapper = await mountSuspended(IntroPlayer, {
    props: { ...LABELS, introTheme, skippable: true, muted },
    slots: { default: game },
  })
  await wrapper.get('.intro-player__skip').trigger('click')
  return wrapper
}

describe('IntroPlayer: бабочки отвечают на выбор', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    scene.answer.mockReset()
  })

  it('один выбор — один взмах, проверка ответа новых не добавляет', async () => {
    const wrapper = await mountGame('butterfly')
    await wrapper.get('.select').trigger('click')
    expect(scene.answer).toHaveBeenCalledOnce()
    await wrapper.get('.correct').trigger('click')
    await wrapper.get('.wrong').trigger('click')
    expect(scene.answer).toHaveBeenCalledOnce()
  })

  it.each(['correct', 'wrong'])('%s без звука выбора (кроссворд, поиск слов) — взмах на каждую проверку', async (verdict) => {
    const wrapper = await mountGame('butterfly')
    await wrapper.get(`.${verdict}`).trigger('click')
    await wrapper.get(`.${verdict}`).trigger('click')
    expect(scene.answer).toHaveBeenCalledTimes(2)
  })

  it('«Открой пары»: взмах только на закрытую карточку', async () => {
    const wrapper = await mountGame('butterfly', { game: () => pairs() })
    await wrapper.get('.back').trigger('click')
    expect(scene.answer).toHaveBeenCalledOnce()
    await wrapper.get('.open').trigger('click')
    wrapper.get('.matched').element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(scene.answer).toHaveBeenCalledOnce()
  })

  it('«Открой пары»: пока поле ждёт, клик по карточке не считается выбором', async () => {
    const wrapper = await mountGame('butterfly', { game: () => pairs(true) })
    await wrapper.get('.back').trigger('click')
    expect(scene.answer).not.toHaveBeenCalled()
  })

  it('клик по кнопке с aria-pressed в других играх сам взмаха не даёт', async () => {
    const wrapper = await mountGame('butterfly', { game: () => h('button', { class: 'option', 'aria-pressed': 'false' }) })
    await wrapper.get('.option').trigger('click')
    expect(scene.answer).not.toHaveBeenCalled()
  })

  it('«Расставь по порядку»: взмах на каждую перестановку', async () => {
    const wrapper = await mountGame('butterfly', { game: () => h(OrderGame) })
    await wrapper.get('.move').trigger('click')
    await wrapper.get('.move').trigger('click')
    expect(scene.answer).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['reduced motion', 'butterfly', true],
    ['другая тема', 'cube', false],
  ])('%s: перестановка взмаха не даёт', async (_, introTheme, reducedMotion) => {
    const wrapper = await mountGame(introTheme, { reducedMotion, game: () => h(OrderGame) })
    await wrapper.get('.move').trigger('click')
    expect(scene.answer).not.toHaveBeenCalled()
  })

  it('при выключенном звуке взмах остаётся', async () => {
    const wrapper = await mountGame('butterfly', { muted: true })
    await wrapper.get('.select').trigger('click')
    expect(scene.answer).toHaveBeenCalledOnce()
  })

  it('при reduced motion взмаха нет', async () => {
    const wrapper = await mountGame('butterfly', { reducedMotion: true })
    await wrapper.get('.select').trigger('click')
    expect(scene.answer).not.toHaveBeenCalled()
  })

  it('другие темы сцену об ответе не просят', async () => {
    const wrapper = await mountGame('cube')
    await wrapper.get('.select').trigger('click')
    expect(scene.answer).not.toHaveBeenCalled()
  })
})

describe('IntroPlayer: звёзды «Меловой доски»', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    scene.answer.mockReset()
  })

  it('каждый выбор обновляет звёзды один раз, независимо от правильности ответа или звука', async () => {
    const wrapper = await mountGame('chalkboard', { muted: true })
    await wrapper.get('.select').trigger('click')
    await wrapper.get('.wrong').trigger('click')
    expect(scene.answer).toHaveBeenCalledOnce()
    await wrapper.get('.select').trigger('click')
    await wrapper.get('.correct').trigger('click')
    expect(scene.answer).toHaveBeenCalledTimes(2)
  })

  it('проверка без звука выбора тоже обновляет звёзды', async () => {
    const wrapper = await mountGame('chalkboard')
    await wrapper.get('.wrong').trigger('click')
    await wrapper.get('.correct').trigger('click')
    expect(scene.answer).toHaveBeenCalledTimes(2)
  })

  it('после смены темы звёзды не получают события', async () => {
    const wrapper = await mountGame('chalkboard')
    await wrapper.get('.select').trigger('click')
    await wrapper.setProps({ introTheme: 'cube' })
    await wrapper.get('.select').trigger('click')
    expect(scene.answer).toHaveBeenCalledOnce()
  })

  it('при reduced motion звёзды не загораются', async () => {
    const wrapper = await mountGame('chalkboard', { reducedMotion: true })
    await wrapper.get('.select').trigger('click')
    expect(scene.answer).not.toHaveBeenCalled()
  })
})
