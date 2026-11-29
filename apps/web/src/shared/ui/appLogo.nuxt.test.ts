import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { AppLogo } from '@/shared'

const MAX_BLINK_DELAY_MS = 5000
const OFFSCREEN_ADVANCE_MS = 15000

let wrapper: VueWrapper | undefined
let notifyObserver: (entries: Partial<IntersectionObserverEntry>[]) => void
let isObserverDisconnected: boolean

function stubBrowserApis() {
  isObserverDisconnected = false
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof notifyObserver) {
      notifyObserver = callback
    }

    observe() {}

    disconnect() {
      isObserverDisconnected = true
    }
  })
}

beforeEach(() => {
  stubBrowserApis()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('AppLogo', () => {
  it('при уходе за пределы экрана останавливает таймеры моргания и возобновляет при возврате', async () => {
    wrapper = await mountSuspended(AppLogo)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    notifyObserver([{ isIntersecting: false }])
    await nextTick()

    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(OFFSCREEN_ADVANCE_MS)
    expect(vi.getTimerCount()).toBe(0)
    expect(wrapper.get('.app-logo__eyes-open').classes()).not.toContain('app-logo__eyes-open--blink')

    notifyObserver([{ isIntersecting: true }])
    await nextTick()

    expect(vi.getTimerCount()).toBeGreaterThan(0)
    vi.advanceTimersByTime(MAX_BLINK_DELAY_MS)
    expect(wrapper.get('.app-logo__eyes-open').classes()).toContain('app-logo__eyes-open--blink')
  })

  it('при размонтировании очищает таймеры и отключает наблюдателя', async () => {
    wrapper = await mountSuspended(AppLogo)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    wrapper.unmount()

    expect(vi.getTimerCount()).toBe(0)
    expect(isObserverDisconnected).toBe(true)
  })
})
