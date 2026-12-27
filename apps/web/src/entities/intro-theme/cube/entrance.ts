import type { IntroEntrance } from '../types'
import { createFadeEntrance } from '../entrances/fadeEntrance'

const MAX_REVEAL_MS = 940

// Погружение уже показывает хаотичный цифровой фон; карточка задания плавно проявляется
// в последнюю секунду. Таймер ждёт приземления, а пропуск сразу показывает задание.
export function createCubeEntrance(stage: HTMLElement): IntroEntrance {
  let stop: (() => void) | undefined
  const fallback = createFadeEntrance()
  return {
    cancel: () => { stop?.(); fallback.cancel() },
    async run(targets) {
      const end = Number(stage.querySelector<HTMLCanvasElement>('.cube-scene__canvas')?.dataset.cubeEnd || 0)
      const remaining = Math.min(MAX_REVEAL_MS, Math.max(0, end - performance.now()))
      if (remaining <= 0 || !targets.card.animate) return fallback.run(targets)
      const { card, onReady } = targets
      const inert = card.inert
      card.inert = true
      const animation = card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: remaining, easing: 'ease-in-out', fill: 'both' })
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
