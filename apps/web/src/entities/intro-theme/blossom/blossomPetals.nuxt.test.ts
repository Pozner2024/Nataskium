import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BlossomGust from './BlossomGust.vue'
import BlossomPetals from './BlossomPetals.vue'

const { loadImage } = vi.hoisted(() => ({ loadImage: vi.fn() }))
vi.mock('../stage/loadImage', () => ({ loadImage }))

const LONGER_THAN_DROP_MS = 7000
const LONGER_THAN_GUST_MS = 4500
let drawImage: ReturnType<typeof vi.fn>
let unmount: (() => void) | undefined

function reduceMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList)
}

async function mountPetals() {
  const wrapper = await mountSuspended(BlossomPetals)
  unmount = () => wrapper.unmount()
  await flushPromises()
  return (wrapper.vm as unknown as { drop: () => void }).drop
}

describe('лепестки «Цветения»', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    reduceMotion(false)
    loadImage.mockResolvedValue(new Image())
    drawImage = vi.fn()
    const ctx = new Proxy({ drawImage }, { get: (target, key) => (key === 'drawImage' ? target.drawImage : () => {}), set: () => true })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as null)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(770)
  })

  afterEach(() => {
    unmount?.()
    unmount = undefined
    vi.useRealTimers()
    vi.restoreAllMocks()
    loadImage.mockReset()
  })

  it('лепесток падает, и холст замирает', async () => {
    const drop = await mountPetals()
    drawImage.mockClear()
    await vi.advanceTimersByTimeAsync(200)
    expect(drawImage).not.toHaveBeenCalled()
    drop()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_DROP_MS)
    expect(drawImage).toHaveBeenCalled()
    drawImage.mockClear()
    await vi.advanceTimersByTimeAsync(500)
    expect(drawImage).not.toHaveBeenCalled()
  })

  it('картинка не загрузилась — ответ проходит без лепестка, следующий пробует снова', async () => {
    loadImage.mockRejectedValueOnce(new Error('сеть'))
    const drop = await mountPetals()
    drop()
    await flushPromises()
    expect(loadImage).toHaveBeenCalledTimes(2)
    drawImage.mockClear()
    drop()
    await vi.advanceTimersByTimeAsync(100)
    expect(drawImage).toHaveBeenCalled()
  })

  it('уход посреди загрузки отменяет её, порыв не начинается', async () => {
    let deliver: (image: HTMLImageElement) => void = () => {}
    loadImage.mockReturnValue(new Promise((resolve) => { deliver = resolve }))
    const wrapper = await mountSuspended(BlossomGust)
    wrapper.unmount()
    expect((loadImage.mock.lastCall![1] as AbortSignal).aborted).toBe(true)
    deliver(new Image())
    await flushPromises()
    drawImage.mockClear()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_GUST_MS)
    expect(drawImage).not.toHaveBeenCalled()
  })

  it('порыв проносится один раз', async () => {
    const wrapper = await mountSuspended(BlossomGust)
    unmount = () => wrapper.unmount()
    await flushPromises()
    drawImage.mockClear()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_GUST_MS)
    expect(drawImage).toHaveBeenCalled()
    drawImage.mockClear()
    await vi.advanceTimersByTimeAsync(LONGER_THAN_GUST_MS)
    expect(drawImage).not.toHaveBeenCalled()
  })

  it('при reduced motion картинка не загружается', async () => {
    reduceMotion(true)
    await mountPetals()
    const wrapper = await mountSuspended(BlossomGust)
    await flushPromises()
    wrapper.unmount()
    expect(loadImage).not.toHaveBeenCalled()
  })
})
