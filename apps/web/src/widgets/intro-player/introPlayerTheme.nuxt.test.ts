import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, inject } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { IntroTheme } from '@/entities/intro-theme'
import { PLAYER_ENTRANCE_KEY, PLAYER_PAUSE_KEY, type PlayerEntrance } from '@/features/play-session'
import { IntroPlayer } from '@/widgets/intro-player'

// Сцена темы подменена: проверяется, как проигрыватель ведёт фазы, а не сама анимация
const scene = vi.hoisted(() => ({ play: vi.fn<() => Promise<void>>(), skip: vi.fn(), finishPlay: () => {} }))
const soundSpy = vi.hoisted(() => ({
  created: 0,
  dispose: vi.fn(),
  unlock: vi.fn(),
  setMuted: vi.fn(),
  stop: vi.fn(),
  play: vi.fn(),
}))

vi.mock('@/entities/intro-theme', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/entities/intro-theme')>()
  const IntroTheme = defineComponent({
    props: { themeKey: { type: String, default: null } },
    setup(_props, { expose }) {
      expose({ play: scene.play, skip: scene.skip })
      return () => h('div', { class: 'scene-stub' })
    },
  })
  return {
    ...original,
    IntroTheme,
    createIntroSound: vi.fn((key: string | null | undefined) => {
      if (!key) return null
      soundSpy.created += 1
      return {
        unlock: soundSpy.unlock,
        play: soundSpy.play,
        setMuted: soundSpy.setMuted,
        stop: soundSpy.stop,
        dispose: soundSpy.dispose,
      }
    }),
  }
})

const LABELS = {
  typeLabel: 'Викторина',
  title: 'Столицы Европы',
  hint: 'Выберите правильный ответ',
  startLabel: 'Начать',
  skipLabel: 'Пропустить заставку',
  enterFullscreenLabel: 'На весь экран',
  exitFullscreenLabel: 'Выйти из полноэкранного режима',
  unmuteLabel: 'Включить звук',
  muteLabel: 'Выключить звук',
  scrollDownLabel: 'Прокрутить вниз',
}

function mountPlayer(introTheme: string | null) {
  return mountSuspended(IntroPlayer, {
    props: { ...LABELS, introTheme },
    slots: { default: () => h('p', { class: 'game' }, 'Вопрос 1') },
  })
}

function prefersReducedMotion(reduce: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reduce } as MediaQueryList)
}

async function clickStart(wrapper: Awaited<ReturnType<typeof mountPlayer>>) {
  await wrapper.find('.intro-player__start-button').trigger('click')
  await flushPromises()
  // Проигрыватель ждёт два кадра, пока устоится размер
  await new Promise((resolve) => setTimeout(resolve, 50))
  await flushPromises()
}

describe('IntroPlayer: тема кодом', () => {
  beforeEach(() => {
    prefersReducedMotion(false)
    scene.play.mockImplementation(() => new Promise<void>((resolve) => (scene.finishPlay = resolve)))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    scene.play.mockReset()
    scene.skip.mockReset()
    soundSpy.created = 0
    soundSpy.dispose.mockReset()
    soundSpy.unlock.mockReset()
    soundSpy.setMuted.mockReset()
    soundSpy.stop.mockReset()
    soundSpy.play.mockReset()
  })

  it('без темы всё по-старому: статичная плата, сцены нет', async () => {
    const wrapper = await mountPlayer(null)
    expect(wrapper.find('.intro-player__pcb').exists()).toBe(true)
    expect(wrapper.find('.scene-stub').exists()).toBe(false)
  })

  it('с темой: сцена вместо статичной платы и ролика', async () => {
    const wrapper = await mountPlayer('nataskium-night')
    expect(wrapper.find('.scene-stub').exists()).toBe(true)
    expect(wrapper.find('.intro-player__pcb').exists()).toBe(false)
    expect(wrapper.find('video').exists()).toBe(false)
  })

  it('«Начать» играет интро, игра появляется только на чистой сцене', async () => {
    const wrapper = await mountPlayer('nataskium-night')
    await clickStart(wrapper)
    expect(scene.play).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.game').exists()).toBe(false)

    scene.finishPlay()
    await flushPromises()
    expect(wrapper.find('.game').exists()).toBe(true)
    expect(wrapper.emitted('done')).toHaveLength(1)
  })

  it('«Меловая доска»: при появлении вопроса игра на паузе и недоступна до последнего кадра', async () => {
    const Timer = defineComponent({
      setup() {
        const paused = inject(PLAYER_PAUSE_KEY)
        return () => h('p', { class: 'timer' }, paused?.value ? 'Пауза' : 'Отсчёт')
      },
    })
    const wrapper = await mountSuspended(IntroPlayer, {
      props: { ...LABELS, introTheme: 'chalkboard' },
      slots: { default: () => h(Timer) },
    })
    await clickStart(wrapper)
    expect(wrapper.find('.timer').exists()).toBe(false)
    expect(wrapper.find('.intro-player__skip').exists()).toBe(true)

    scene.finishPlay()
    await flushPromises()
    expect(wrapper.get('.timer').text()).toBe('Пауза')
    expect(wrapper.get('.intro-player__body').attributes('inert')).toBeDefined()
    expect(wrapper.find('.intro-player__skip').exists()).toBe(true)
    expect(wrapper.emitted('done')).toBeUndefined()

    wrapper.getComponent(IntroTheme).vm.$emit('clean')
    await flushPromises()
    expect(wrapper.get('.timer').text()).toBe('Отсчёт')
    expect(wrapper.get('.intro-player__body').attributes('inert')).toBeUndefined()
    expect(wrapper.find('.intro-player__skip').exists()).toBe(false)
    expect(wrapper.emitted('done')).toHaveLength(1)
    wrapper.unmount()
  })

  it('«Пропустить» во время интро сразу открывает игру', async () => {
    const wrapper = await mountPlayer('nataskium-night')
    await clickStart(wrapper)
    await wrapper.find('.intro-player__skip').trigger('click')
    await flushPromises()
    expect(scene.skip).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.game').exists()).toBe(true)
    expect(wrapper.emitted('done')).toHaveLength(1)
  })

  it('при prefers-reduced-motion «Начать» сразу открывает игру без интро', async () => {
    prefersReducedMotion(true)
    const wrapper = await mountPlayer('nataskium-night')
    await wrapper.find('.intro-player__start-button').trigger('click')
    await flushPromises()
    expect(scene.play).not.toHaveBeenCalled()
    expect(wrapper.find('.game').exists()).toBe(true)
  })

  it('тема «день» включает светлую палитру игры', async () => {
    const wrapper = await mountPlayer('nataskium-day')
    expect(wrapper.find('.intro-player').classes()).toContain('intro-player--light')
  })

  it('«Природа света» сохраняет светлую палитру обложки, интро и задания', async () => {
    const wrapper = await mountPlayer('nature-of-light')
    const player = wrapper.get('.intro-player')
    expect(player.classes()).toContain('intro-player--light')

    await clickStart(wrapper)
    expect(scene.play).toHaveBeenCalledTimes(1)
    expect(player.classes()).toContain('intro-player--light')

    await wrapper.get('.intro-player__skip').trigger('click')
    await flushPromises()
    expect(player.classes()).toContain('intro-player--light')
    expect(wrapper.find('.game').exists()).toBe(true)
  })

  it('во время интро темы есть кнопка звука: выключает и включает звук', async () => {
    const wrapper = await mountPlayer('nataskium-night')
    await clickStart(wrapper)
    await wrapper.get('[aria-label="Выключить звук"]').trigger('click')
    expect(wrapper.find('[aria-label="Включить звук"]').exists()).toBe(true)
  })

  it('смена nataskium-night → nataskium-day пересоздаёт swap, но сохраняет разблокированный themeSound без dispose', async () => {
    let entrance: PlayerEntrance | null = null
    const Probe = defineComponent({
      setup() {
        entrance = inject(PLAYER_ENTRANCE_KEY, null)
        return () => h('p', { class: 'game' }, 'Вопрос 1')
      },
    })
    const wrapper = await mountSuspended(IntroPlayer, {
      props: { ...LABELS, introTheme: 'nataskium-night', intro: false },
      slots: { default: () => h(Probe) },
    })
    const firstSwap = entrance!.swap?.()
    expect(soundSpy.created).toBe(1)

    await wrapper.setProps({ introTheme: 'nataskium-day' })
    await flushPromises()

    expect(wrapper.find('.intro-player').classes()).toContain('intro-player--light')
    expect(soundSpy.created).toBe(1)
    expect(soundSpy.dispose).not.toHaveBeenCalled()
    expect(entrance!.swap?.()).not.toBe(firstSwap)

    wrapper.unmount()
    expect(soundSpy.dispose).toHaveBeenCalledTimes(1)
  })
})
