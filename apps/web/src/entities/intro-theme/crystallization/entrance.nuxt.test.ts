import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCrystallizationEntrance } from './entrance'

const REMAINING_MS = 400

function setup() {
  const stage = document.createElement('div')
  stage.innerHTML = '<canvas class="crystallization-scene__canvas"></canvas>'
  stage.querySelector('canvas')!.dataset.crystalEnd = String(performance.now() + REMAINING_MS)
  const card = document.createElement('div')
  let finishAnimation: () => void = () => {}
  const animation = { finished: new Promise<void>((resolve) => { finishAnimation = resolve }), cancel: vi.fn() }
  card.animate = vi.fn(() => animation) as never
  const onReady = vi.fn()
  const entrance = createCrystallizationEntrance(stage)
  return { card, animation, onReady, entrance, finishAnimation: () => finishAnimation(), targets: { card, onReady } as unknown as Parameters<typeof entrance.run>[0] }
}

describe('«Кристаллизация»: появление карточки', () => {
  afterEach(() => vi.restoreAllMocks())

  it('карточка недоступна для нажатий, пока интро не закончилось', async () => {
    const { card, animation, onReady, entrance, targets, finishAnimation } = setup()
    const run = entrance.run(targets)
    expect(onReady).toHaveBeenCalledOnce()
    expect(card.inert).toBe(true)
    const { duration } = vi.mocked(card.animate).mock.calls[0]![1] as KeyframeAnimationOptions
    expect(duration).toBeGreaterThan(0)
    expect(duration).toBeLessThanOrEqual(REMAINING_MS)

    finishAnimation()
    await run
    expect(card.inert).toBeFalsy()
    expect(animation.cancel).toHaveBeenCalledOnce()
  })

  it('пропуск сразу открывает карточку', async () => {
    const { card, entrance, targets } = setup()
    const run = entrance.run(targets)
    entrance.cancel()
    await run
    expect(card.inert).toBeFalsy()
  })
})