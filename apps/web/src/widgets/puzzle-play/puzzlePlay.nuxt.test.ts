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

  it('возвращает фокус на деталь по Escape, обновляет live-узел при повторной ошибке и скрывает занятый слот', async () => {
    const wrapper = await mountSuspended(PuzzlePlay, {
      props: { initial: PUZZLE },
      attachTo: document.body,
    })
    try {
      await wrapper.get('img[hidden]').trigger('load')
      await nextTick()

      const piece = wrapper.get('.puzzle-board__piece[data-index="0"]')
      await piece.trigger('click')
      await nextTick()

      // Две ошибки подряд на разных слотах пересоздают span в role="status" для скринридера.
      await wrapper.get('.puzzle-board__slot[data-index="1"]').trigger('click')
      const firstErrorEl = wrapper.get('.puzzle-board__error').element
      await wrapper.get('.puzzle-board__slot[data-index="2"]').trigger('click')
      const secondErrorEl = wrapper.get('.puzzle-board__error').element
      expect(secondErrorEl).not.toBe(firstErrorEl)

      // Escape возвращает фокус на ранее выбранную деталь в лотке.
      await wrapper.get('.puzzle-board').trigger('keydown.esc')
      await nextTick()
      expect(document.activeElement).toBe(piece.element)

      // После установки детали слот скрыт от скринридера и больше не кнопка.
      await piece.trigger('click')
      await wrapper.get('.puzzle-board__slot[data-index="0"]').trigger('click')
      const placedSlot = wrapper.get('.puzzle-board__slot[data-index="0"]')
      expect(placedSlot.attributes('aria-hidden')).toBe('true')
      expect(placedSlot.attributes('role')).toBeUndefined()
      expect(placedSlot.attributes('tabindex')).toBeUndefined()
      expect(placedSlot.attributes('aria-label')).toBeUndefined()
      expect(placedSlot.attributes('aria-disabled')).toBeUndefined()
    } finally {
      wrapper.unmount()
    }
  })
})
