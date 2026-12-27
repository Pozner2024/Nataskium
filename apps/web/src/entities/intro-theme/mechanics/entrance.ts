import { createSlideSwap } from '../entrances/slideSwap'
import type { IntroEntrance, IntroSound, QuestionSwap } from '../types'

const CARD_MS = 1000
const ITEM_MS = 520
const ITEM_START_MS = 260
const ITEM_STEP_MS = 50
// У больших заданий элементов много: последние не ждут дольше этого
const MAX_ITEM_DELAY_MS = ITEM_START_MS + 220
const EASING = 'cubic-bezier(.2, .7, .2, 1)'

// Карточка проступает из света лампы и встаёт на место, пока камера заканчивает отъезд
export function createMechanicsEntrance(sound: IntroSound | null): IntroEntrance {
  let animations: Animation[] = []

  function cancel() {
    for (const animation of animations) animation.cancel()
    animations = []
  }

  async function run({ card, items, onReady }: Parameters<IntroEntrance['run']>[0]) {
    cancel()
    const wasInert = card.inert
    card.inert = true
    try {
      if (typeof card.animate === 'function') {
        animations.push(card.animate([
          { opacity: 0, transform: 'translateY(26px) scale(.975)' },
          { opacity: 1, transform: 'none' },
        ], { duration: CARD_MS, easing: EASING }))
        const targets = items.filter((item) => !items.some((other) => other !== item && other.contains(item)))
        targets.forEach((item, index) => {
          const delay = Math.min(ITEM_START_MS + index * ITEM_STEP_MS, MAX_ITEM_DELAY_MS)
          animations.push(item.animate([
            { opacity: 0, transform: 'translateY(12px)' },
            { opacity: 1, transform: 'none' },
          ], { duration: ITEM_MS, delay, easing: EASING, fill: 'backwards' }))
        })
        sound?.play('mechanicsCard')
      }
      onReady()
      // Отменённая анимация сразу показывает итоговое состояние
      await Promise.allSettled(animations.map((animation) => animation.finished))
    } finally {
      card.inert = wasInert
    }
  }

  return { run, cancel }
}

// Новый вопрос появляется сразу, маятник за карточкой ходит сам по себе
export function createMechanicsSwap(advance: () => void): QuestionSwap {
  const slide = createSlideSwap(false)
  return {
    enter(targets) {
      advance()
      return slide.enter(targets)
    },
    cancel: slide.cancel,
  }
}
