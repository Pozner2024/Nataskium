import type { GameSoundName } from '@/entities/intro-theme'

// У «Открой пары» нет игровых звуков, поэтому выбор там виден только по клику на закрытую карточку
const CLOSED_CARD = '.flip-pairs-board__grid:not(.flip-pairs-board__grid--locked) button[aria-pressed="false"]:not(:disabled)'

// Когда бабочкам отвечать: один взмах на один выбор
export function useButterflyAnswer(flap: () => void) {
  let hasSelectSound = false

  function onSound(name: GameSoundName): void {
    if (name === 'select') hasSelectSound = true
    // Кроссворд и поиск слов звучат только при проверке: в играх со звуком выбора взмах на ней был бы вторым
    else if (hasSelectSound) return
    flap()
  }

  function onClick(target: Element): void {
    if (!hasSelectSound && target.closest(CLOSED_CARD)) flap()
  }

  return { onSound, onClick }
}
