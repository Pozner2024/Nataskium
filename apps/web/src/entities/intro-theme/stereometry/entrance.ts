import type { IntroEntrance, IntroSound, QuestionSwap } from '../types'

const FIRST_MS = 1500
export const STEREOMETRY_SWAP_MS = 760
const FADE_FRACTION = 560 / FIRST_MS
const HORIZON = 0.689
const APPROACH = 'scale(.025) perspective(1280px) rotateY(-9deg) rotateX(4deg)'
const EASING = 'cubic-bezier(.45, 0, .55, 1)'

// Точка схода улиц привязана к сцене, а положение карточки зависит от высоты задания.
function horizon(stage: HTMLElement, card: HTMLElement): string {
  const scene = stage.getBoundingClientRect()
  const bounds = card.getBoundingClientRect()
  return `${scene.left + scene.width / 2 - bounds.left}px ${scene.top + scene.height * HORIZON - bounds.top}px`
}

function createApproach(stage: HTMLElement, sound: IntroSound | null, duration: number) {
  let active: Animation | null = null

  function cancel() {
    active?.cancel()
    active = null
  }

  async function fly(card: HTMLElement) {
    cancel()
    if (typeof card.animate !== 'function') return

    const transformOrigin = horizon(stage, card)
    const animation = card.animate([
      { transformOrigin, transform: APPROACH, opacity: 0, easing: EASING },
      { offset: FADE_FRACTION, opacity: 1 },
      { transformOrigin, transform: 'none', opacity: 1 },
    ], { duration })
    active = animation
    sound?.play('paper')
    try {
      await animation.finished
    } catch {
      // При отмене браузер сразу показывает итоговое состояние.
    } finally {
      if (active === animation) active = null
    }
  }

  return { fly, cancel }
}

export function createStereometryEntrance(stage: HTMLElement, sound: IntroSound | null): IntroEntrance {
  const approach = createApproach(stage, sound, FIRST_MS)
  return {
    async run({ card, onReady }) {
      const inert = card.inert
      card.inert = true
      try {
        const flight = approach.fly(card)
        onReady()
        await flight
      } finally {
        card.inert = inert
      }
    },
    cancel: approach.cancel,
  }
}

export function createStereometrySwap(
  stage: HTMLElement,
  sound: IntroSound | null,
  advance: (index?: number) => void,
): QuestionSwap {
  const approach = createApproach(stage, sound, STEREOMETRY_SWAP_MS)
  return {
    enter({ card, index }) {
      advance(index)
      return approach.fly(card)
    },
    cancel: approach.cancel,
  }
}
