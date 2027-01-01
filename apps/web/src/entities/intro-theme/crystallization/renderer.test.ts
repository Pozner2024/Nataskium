import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, pickTier, type Pictures } from './renderer'

const { render, resize, createStage, hero } = await vi.hoisted(async () => ({
  render: vi.fn(),
  resize: vi.fn(),
  createStage: vi.fn(),
  hero: (await import('./crystals')).createCrystals()[0]!,
}))
vi.mock('./stage', () => ({ DROP_AT: [0, 0], createStage }))

const loseContext = vi.fn()

function createCanvas(extensions = ['EXT_color_buffer_float'], renderer = 'Apple GPU') {
  const getExtension = (name: string) => name === 'WEBGL_lose_context' ? { loseContext } : extensions.includes(name) ? {} : null
  return { clientWidth: 600, clientHeight: 400, width: 0, height: 0, getContext: () => ({ getExtension, getParameter: () => renderer, readPixels: vi.fn() }) } as unknown as HTMLCanvasElement
}

function create(canvas: HTMLCanvasElement) {
  return createRenderer(canvas, {} as Pictures, 'mobile', new AbortController().signal)
}

describe('«Кристаллизация»: качество', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', { devicePixelRatio: 1 })
    createStage.mockResolvedValue({ render, resize, hero })
  })

  it('облегчение сцены не стирает кадр на экране: размер меняется только вместе с отрисовкой', async () => {
    const canvas = createCanvas()
    const renderer = (await create(canvas))!
    renderer.draw(0)
    expect(canvas.width).toBe(600)
    expect(resize).toHaveBeenCalledExactlyOnceWith(600, 400)

    expect(renderer.reduceQuality()).toBe(true)
    expect(canvas.width).toBe(600)

    renderer.draw(1)
    expect(canvas.width).toBeLessThan(600)
    expect(resize).toHaveBeenLastCalledWith(canvas.width, canvas.height)
  })

  it('когда уменьшать больше некуда, сообщает об этом', async () => {
    const renderer = (await create(createCanvas()))!
    let steps = 0
    while (renderer.reduceQuality()) steps++
    expect(steps).toBeGreaterThan(0)
    expect(steps).toBeLessThan(5)
  })

  it.each([
    { milliseconds: 10, isReady: true, width: 600 },
    { milliseconds: 60, isReady: true, width: 360 },
    { milliseconds: 900, isReady: false, width: 600 },
    { milliseconds: 3000, isReady: false, width: 90 },
  ])('пробный кадр за $milliseconds мс: интро играет — $isReady', async ({ milliseconds, isReady, width }) => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const canvas = createCanvas()
    render.mockImplementation(() => { now += (milliseconds * canvas.width * canvas.height) / (600 * 400) })
    const renderer = (await create(canvas))!
    expect(await renderer.warmUp()).toBe(isReady)
    renderer.draw(0)
    expect(canvas.width).toBe(width)
    render.mockReset()
    vi.restoreAllMocks()
  })

  it('без дробных форматов сцена не создаётся, а контекст освобождается', async () => {
    expect(await create(createCanvas([]))).toBeNull()
    expect(createStage).not.toHaveBeenCalled()
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('ошибка шейдера не оставляет занятой видеопамяти', async () => {
    createStage.mockRejectedValue(new Error('shader'))
    await expect(create(createCanvas())).rejects.toThrow('shader')
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('слабый GPU выбирает слабое качество даже на быстром по CPU устройстве', async () => {
    const renderer = await create(createCanvas(['EXT_color_buffer_float'], 'Adreno (TM) 610'))
    expect(renderer?.tier).toBe('weak')
    expect(createStage.mock.lastCall![3]).toEqual({ octaves: 2, taps: 8, copies: 1, isLight: true })
  })

  it('не собирает шейдеры на программном рендерере', async () => {
    expect(await create(createCanvas(['EXT_color_buffer_float'], 'SwiftShader'))).toBeNull()
    expect(createStage).not.toHaveBeenCalled()
    expect(loseContext).toHaveBeenCalledOnce()
  })

  it('слабое устройство сразу получает облегчённую сцену', () => {
    expect(pickTier(1366, 8)).toBe('desktop')
    expect(pickTier(375, 8)).toBe('mobile')
    expect(pickTier(1366, 2)).toBe('weak')
    expect(pickTier(1366, 8, 2)).toBe('weak')
  })
})
