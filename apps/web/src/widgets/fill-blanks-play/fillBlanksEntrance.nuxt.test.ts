import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntroEntrance, IntroEntranceTargets } from '@/entities/intro-theme'
import { PLAYER_ENTRANCE_KEY, type PlayerEntrance } from '@/features/play-session'
import FillBlanksPlay from './FillBlanksPlay.vue'
import { useFillBlanksPlayStore } from './store'

vi.mock('@/entities/fill-blanks', () => ({ fillBlanksPlayApi: { finish: vi.fn() } }))
vi.mock('@/entities/quiz', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/quiz')>()),
  playApi: { get: vi.fn() },
}))

const TOKEN = 'abcdefghijklmnopqrstuv'
const SOURCE = { kind: 'share', token: TOKEN } as const
const START = new Date('2026-01-01T10:00:00Z').getTime()
const FLIGHT_MS = 5000
const FAKE_TIMERS = ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const

function initial(timer: unknown = { mode: 'none' }) {
  return {
    type: 'fillblanks' as const,
    title: 'Животные',
    showAnswers: true,
    version: 'v1',
    introTheme: 'nataskium-night' as const,
    timer,
    segments: ['Кот ', ', а собака ', '.'],
    words: ['лает', 'мяукает'],
  } as never
}

function fakeEntrance() {
  const state: { targets: IntroEntranceTargets | null; land: () => void } = { targets: null, land: () => {} }
  const entrance: IntroEntrance = {
    run: vi.fn((targets: IntroEntranceTargets) => {
      state.targets = targets
      targets.onReady()
      return new Promise<void>((resolve) => (state.land = resolve))
    }),
    cancel: vi.fn(() => state.land()),
  }
  return { entrance, state }
}

function playerContext(entrance: IntroEntrance | null): PlayerEntrance {
  let taken = false
  return {
    framed: true,
    take: () => {
      if (taken) return null
      taken = true
      return entrance
    },
  }
}

const mounted: { unmount: () => void }[] = []

async function mountPlay(context: PlayerEntrance | null, response = initial()) {
  const provide = context ? { [PLAYER_ENTRANCE_KEY as symbol]: context } : {}
  const wrapper = await mountSuspended(FillBlanksPlay, {
    props: { source: SOURCE, initial: response },
    attachTo: document.body,
    global: { provide },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.resetAllMocks()
  useFillBlanksPlayStore().status = 'loading'
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('FillBlanksPlay: вылет доски (тема кодом)', () => {
  it('вылетают лоток со словами и связный текст с пропусками', async () => {
    const { entrance, state } = fakeEntrance()
    await mountPlay(playerContext(entrance))

    expect(entrance.run).toHaveBeenCalledTimes(1)
    const classes = state.targets!.items.map((item) => item.className.split(' ')[0])
    expect(classes).toEqual(['fill-blanks-board__tray', 'fill-blanks-board__passage'])
  })

  it('фокус на заголовке задания и перезапуск отсчёта — только после приземления', async () => {
    const store = useFillBlanksPlayStore()
    const restartClock = vi.spyOn(store, 'restartClock')
    const { entrance, state } = fakeEntrance()
    const wrapper = await mountPlay(playerContext(entrance))

    expect(document.activeElement).not.toBe(wrapper.get('.fill-blanks-board__task').element)
    expect(restartClock).not.toHaveBeenCalled()

    state.land()
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.get('.fill-blanks-board__task').element)
    expect(restartClock).toHaveBeenCalledTimes(1)
  })

  it('без проигрывателя: отсчёт не перезапускается, рамки нет, фокус на заголовке сразу', async () => {
    const store = useFillBlanksPlayStore()
    const restartClock = vi.spyOn(store, 'restartClock')
    const wrapper = await mountPlay(null)

    expect(restartClock).not.toHaveBeenCalled()
    expect(wrapper.find('.entrance-card--framed').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.fill-blanks-board__task').element)
  })

  it('секундомер идёт от приземления, а не от загрузки', async () => {
    vi.useFakeTimers({ toFake: [...FAKE_TIMERS] })
    vi.setSystemTime(START)
    const store = useFillBlanksPlayStore()
    const { entrance, state } = fakeEntrance()
    await mountPlay(playerContext(entrance), initial({ mode: 'stopwatch' }))
    expect(store.startedAt).toBeNull()

    await vi.advanceTimersByTimeAsync(FLIGHT_MS)
    state.land()
    await flushPromises()
    expect(store.startedAt).toBe(START + FLIGHT_MS)
  })
})
