import { describe, expect, it, vi } from 'vitest'
import { createIntroEntrance } from '@/entities/intro-theme'

const REMAINING_MS = 400

function setup(end: number | null) {
  const stage = document.createElement('div')
  stage.innerHTML = '<div class="sunny-desk-scene"></div>'
  if (end !== null) stage.querySelector<HTMLElement>('.sunny-desk-scene')!.dataset.sunnyDeskEnd = String(end)
  const card = document.createElement('div')
  const animate = vi.fn(() => ({ finished: new Promise<void>(() => {}), finish: vi.fn(), cancel: vi.fn() }))
  card.animate = animate as never
  const onReady = vi.fn()
  const entrance = createIntroEntrance('sunny-desk', stage, false, null)!
  return { card, animate, onReady, entrance, targets: { card, dots: null, items: [], ceiling: null, onReady } }
}

describe('«Солнечный стол»: появление карточки', () => {
  it('карточка поднимается, пока интро доигрывает, и до конца недоступна для нажатий', async () => {
    const { card, animate, onReady, entrance, targets } = setup(performance.now() + REMAINING_MS)
    const run = entrance.run(targets)
    expect(onReady).toHaveBeenCalledOnce()
    expect(card.inert).toBe(true)
    const [frames, options] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions]
    expect(frames[0]).toHaveProperty('transform')
    expect(options.duration).toBeGreaterThan(0)
    expect(options.duration).toBeLessThanOrEqual(REMAINING_MS)

    entrance.cancel()
    await run
    expect(card.inert).toBeFalsy()
  })

  it('после пропуска конца интро нет — карточка просто проявляется', () => {
    const { card, animate, entrance, targets } = setup(null)
    void entrance.run(targets)
    expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], expect.anything())
    expect(card.inert).toBeFalsy()
    entrance.cancel()
  })
})
