import type { PlayPuzzleResponse } from '@nataskium/shared/schemas'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { PLAYER_PAUSE_KEY } from '@/features/play-session'
import PuzzlePlay from './PuzzlePlay.vue'

const LIMIT_SECONDS = 60
const LIMIT_MS = LIMIT_SECONDS * 1000
const PUZZLE: PlayPuzzleResponse = {
  type: 'puzzle',
  title: 'Карта',
  version: 'v1',
  introTheme: 'nataskium-night',
  timer: { mode: 'limit', seconds: LIMIT_SECONDS },
  imageUrl: 'https://storage.example.test/map.webp',
  size: 2,
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Пазлы с ограничением времени', () => {
  it('не тратит время на повторную загрузку и паузу, после тайм-аута позволяет начать заново', async () => {
    const paused = ref(false)
    const wrapper = await mountSuspended(PuzzlePlay, {
      props: { initial: PUZZLE },
      global: { provide: { [PLAYER_PAUSE_KEY]: paused } },
    })
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    try {
      await wrapper.get('img[hidden]').trigger('error')
      await vi.advanceTimersByTimeAsync(LIMIT_MS)
      expect(wrapper.find('[role="alert"]').exists()).toBe(true)
      await wrapper.get('.puzzle-play__retry').trigger('click')
      await wrapper.get('img[hidden]').trigger('load')
      await nextTick()
      expect(wrapper.findAll('.puzzle-board__piece:not([disabled])')).toHaveLength(4)

      await vi.advanceTimersByTimeAsync(LIMIT_MS / 2)
      paused.value = true
      await nextTick()
      await vi.advanceTimersByTimeAsync(LIMIT_MS)
      expect(wrapper.find('.puzzle-board').exists()).toBe(true)
      paused.value = false
      await nextTick()
      await vi.advanceTimersByTimeAsync(LIMIT_MS / 2)

      expect(wrapper.find('.puzzle-play__result').exists()).toBe(true)
      expect(wrapper.find('.puzzle-play__picture').exists()).toBe(false)
      await wrapper.get('.puzzle-play__again').trigger('click')
      await nextTick()
      expect(wrapper.findAll('.puzzle-board__piece:not([disabled])')).toHaveLength(4)
    } finally {
      wrapper.unmount()
    }
  })

  it('засчитывает сборку на границе лимита до срабатывания тайм-аута как победу', async () => {
    const wrapper = await mountSuspended(PuzzlePlay, {
      props: { initial: PUZZLE },
    })
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    try {
      await wrapper.get('img[hidden]').trigger('load')
      await nextTick()

      // Передвигаем часы ровно на границу лимита без тика интервала таймера.
      vi.setSystemTime(Date.now() + LIMIT_MS)
      for (let index = 0; index < 4; index++) {
        await wrapper.get(`.puzzle-board__piece[data-index="${index}"]`).trigger('click')
        await wrapper.get(`.puzzle-board__slot[data-index="${index}"]`).trigger('click')
      }
      await nextTick()

      expect(wrapper.find('.puzzle-play__result').exists()).toBe(true)
      expect(wrapper.find('.puzzle-play__picture').exists()).toBe(true)
    } finally {
      wrapper.unmount()
    }
  })
})
