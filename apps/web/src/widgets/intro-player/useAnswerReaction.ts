import type { GameSoundName } from '@/entities/intro-theme'

// У «Открой пары» нет игровых звуков, поэтому выбор там виден только по клику на закрытую карточку
const CLOSED_CARD = '.flip-pairs-board__grid:not(.flip-pairs-board__grid--locked) button[aria-pressed="false"]:not(:disabled)'

// Когда теме отвечать на выбор (взмах бабочки, лепесток): один отклик на один выбор
export function useAnswerReaction(react: () => void) {
  let hasSelectSound = false

  function onSound(name: GameSoundName): void {
    if (name === 'select') hasSelectSound = true
    // Кроссворд и поиск слов звучат только при проверке: в играх со звуком выбора отклик на ней был бы вторым
    else if (hasSelectSound) return
    react()
  }

  function onClick(target: Element): void {
    if (!hasSelectSound && target.closest(CLOSED_CARD)) react()
  }

  return { onSound, onClick }
}
