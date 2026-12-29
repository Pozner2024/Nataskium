import type { IntroEntrance } from '../types'
import { createFadeEntrance } from './fadeEntrance'

const MAX_REVEAL_MS = 750
const RISE = 'translateY(14px)'

// Карточка проявляется, пока интро доигрывает. Таймер ждёт конца интро, а пропуск сразу показывает задание.
// readEnd — конец интро по часам performance.now(), 0 — интро уже закончилось
export function createTimedEntrance(readEnd: () => number): IntroEntrance {
  let stop: (() => void) | undefined
  const fallback = createFadeEntrance()
  return {
    cancel: () => {
      stop?.()
      fallback.cancel()
    },
    async run(targets) {
      const remaining = Math.min(MAX_REVEAL_MS, readEnd() - performance.now())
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
