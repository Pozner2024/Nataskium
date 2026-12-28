import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BeyondThePageScene from './BeyondThePageScene.vue'

afterEach(() => vi.restoreAllMocks())

describe('«За пределами страницы»: ролик по форме сцены', () => {
  it.each([
    ['телефон', 360, 712, 'intro-portrait'],
    ['квадратная сцена', 600, 600, 'intro-portrait'],
    ['телефон на боку', 640, 260, 'intro-small'],
    ['планшет', 721, 541, 'intro'],
    ['компьютер', 1345, 757, 'intro'],
  ])('%s', async (_name, width, height, film) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue()
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue()
    const wrapper = await mountSuspended(BeyondThePageScene, { props: { sound: null, active: false } })
    void wrapper.vm.play()
    await vi.waitFor(() => expect(wrapper.get('video').element.src).toContain(`/${film}.mp4`))
    wrapper.unmount()
  })
})
