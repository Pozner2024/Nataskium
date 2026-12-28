import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BeyondThePageScene from './BeyondThePageScene.vue'

const HEAD_UPDATE_MS = 50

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

  it.each([
    ['обычный режим', false, ['intro-portrait']],
    ['уменьшенное движение', true, []],
  ])('заранее скачивается только нужный ролик: %s', async (_name, reduced, films) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(712)
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reduced } as MediaQueryList)
    const prefetched = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="prefetch"][as="video"]')]
      .map(({ href }) => /([\w-]+)\.mp4/.exec(href)?.[1])
    const wrapper = await mountSuspended(BeyondThePageScene, { props: { sound: null, active: false } })
    await new Promise(resolve => setTimeout(resolve, HEAD_UPDATE_MS))
    expect(prefetched()).toEqual(films)
    wrapper.unmount()
  })
})
