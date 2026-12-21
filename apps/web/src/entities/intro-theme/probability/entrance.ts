import type { IntroEntrance, IntroSound } from '../types'

const DURATION_MS = 640
const INITIAL_SCALE = 0.62

export function createProbabilityEntrance(stage: HTMLElement, sound: IntroSound | null): IntroEntrance {
  let animations: Animation[] = []
  let currentRun = 0

  function cancel() {
    currentRun++
    for (const animation of animations) animation.cancel()
    animations = []
  }

  async function run({ card, items, onReady }: Parameters<IntroEntrance['run']>[0]) {
    cancel()
    const runId = currentRun
    const bounds = stage.getBoundingClientRect()
    const centerX = bounds.left + bounds.width / 2
    const centerY = bounds.top + bounds.height / 2
    const targets = items.filter((item) => !items.some((other) => other !== item && other.contains(item)))
    const timing = { duration: DURATION_MS, easing: 'cubic-bezier(.16,.76,.26,1)' }
    try {
      for (const item of targets) {
        if (typeof item.animate !== 'function') continue
        const rect = item.getBoundingClientRect()
        const x = (centerX - rect.left - rect.width / 2) * (1 - INITIAL_SCALE)
        const y = (centerY - rect.top - rect.height / 2) * (1 - INITIAL_SCALE)
        animations.push(item.animate([
          { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${INITIAL_SCALE})` },
          { opacity: 1, transform: 'none' },
        ], timing))
      }
      if (!animations.length && typeof card.animate === 'function') {
        animations.push(card.animate([{ opacity: 0 }, { opacity: 1 }], timing))
      }
    } finally {
      onReady()
    }
    const results = await Promise.allSettled(animations.map((animation) => animation.finished))
    if (runId !== currentRun) return
    animations = []
    if (results.length && results.every((result) => result.status === 'fulfilled')) {
      sound?.play('probabilityLanding')
    }
  }

  return { run, cancel }
}
