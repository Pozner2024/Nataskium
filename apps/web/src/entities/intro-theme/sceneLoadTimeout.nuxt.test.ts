import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProbabilityScene from './probability/ProbabilityScene.vue'
import StereometryScene from './stereometry/StereometryScene.vue'
import { LOAD_TIMEOUT_MS } from './withTimeout'

vi.mock('./probability/renderer', () => new Promise(() => {}))
vi.mock('./stereometry/renderer', () => new Promise(() => {}))

afterEach(() => {
  vi.useRealTimers()
})

describe('Заставка не загрузилась: игра начинается без неё', () => {
  it.each([
    ['Вероятность', ProbabilityScene],
    ['Стереометрия', StereometryScene],
  ])('%s', async (_name, scene) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const wrapper = await mountSuspended(scene, { props: { tone: 'dark' } })
    const finished = vi.fn()
    void wrapper.vm.play().then(finished)
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS)
    expect(finished).toHaveBeenCalled()
    wrapper.unmount()
  })
})
