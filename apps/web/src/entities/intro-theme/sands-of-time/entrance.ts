import type { IntroEntrance } from '../types'
import { createFadeEntrance } from '../entrances/fadeEntrance'

const MAX_REVEAL_MS = 750
const RISE = 'translateY(14px)'

// Волна расходится, и в просвете проявляется карточка. Таймер ждёт конца интро, а пропуск сразу показывает задание
export function createSandsOfTimeEntrance(stage: HTMLElement): IntroEntrance {
  let stop: (() => void) | undefined
  const fallback = createFadeEntrance()
  return {
    cancel: () => {
      stop?.()
      fallback.cancel()
    },
    async run(targets) {
      const end = Number(stage.querySelector<HTMLCanvasElement>('.sands-of-time-scene__canvas')?.dataset.sandsEnd || 0)
      const remaining = Math.min(MAX_REVEAL_MS, end - performance.now())
      const { card, onReady } = targets
      if (remaining <= 0 || !card.animate) return fallback.run(targets)
      const inert = card.inert
      card.inert = true
      const animation = card.animate([{ opacity: 0, transform: RISE }, { opacity: 1, transform: 'none' }], { duration: remaining, easing: 'ease-out', fill: 'both' })
      onReady()
      let timeout = 0
      try {
        await new Promise<void>((resolve) => {
          stop = resolve
          timeout = window.setTimeout(resolve, remaining)
          void animation.finished.then(() => resolve(), () => resolve())
        })
      } finally {
        clearTimeout(timeout)
        stop = undefined
        animation.cancel()
        card.inert = inert
      }
    },
  }
}
