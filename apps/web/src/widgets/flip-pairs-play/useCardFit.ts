import { onBeforeUnmount, watch, type Ref } from 'vue'

// От обычного поля к самому крупному; стили ступеней — в FlipPairsBoard.vue
const FIT_STEPS = [null, 'small', 'smallest', 'tall', 'large'] as const
const MIN_PICTURE_HEIGHT_PX = 40
const MIN_EDGE_PX = 4
const ROUNDING_PX = 1

function isTextCut(text: HTMLElement): boolean {
  const face = text.parentElement
  if (!face) return false
  const bottom = text.offsetTop + text.offsetHeight
  return text.scrollHeight > text.clientHeight + ROUNDING_PX || text.offsetTop < MIN_EDGE_PX || bottom > face.clientHeight - MIN_EDGE_PX
}

function isPictureTooSmall(text: HTMLElement): boolean {
  const picture = text.parentElement?.querySelector<HTMLElement>('.flip-pairs-board__media')
  return picture !== null && picture !== undefined && picture.offsetHeight < MIN_PICTURE_HEIGHT_PX
}

// Карточки должны быть видны все вместе, поэтому поле меняется, только если самый длинный текст иначе не виден целиком.
// Меняется сразу всё поле: по закрытой карточке не должно быть видно, что на ней длинный текст
export function useCardFit(
  board: Ref<HTMLElement | null>,
  grid: Ref<HTMLElement | null>,
  scroll: Ref<HTMLElement | null> | null,
  cards: () => unknown,
) {
  let observer: ResizeObserver | null = null
  let fittedSize = ''

  const boardSize = () => `${board.value?.offsetWidth}x${board.value?.offsetHeight}`

  function fitCards(): void {
    const element = grid.value
    if (!element) return
    // Пока поле меряется, оно короче: без возврата прокрутка сбилась бы
    const scrollTop = scroll?.value?.scrollTop ?? 0
    const texts = [...element.querySelectorAll<HTMLElement>('.flip-pairs-board__text')]
    for (const step of FIT_STEPS) {
      if (step) element.dataset.fit = step
      else delete element.dataset.fit
      if (!texts.some(text => isTextCut(text) || (step !== null && isPictureTooSmall(text)))) break
    }
    if (scroll?.value) scroll.value.scrollTop = scrollTop
    fittedSize = boardSize()
  }

  // Вызывается до вылета карточек: он запоминает их места
  function startCardFit(): void {
    fitCards()
    if (typeof ResizeObserver !== 'undefined' && board.value) {
      observer = new ResizeObserver(() => {
        if (boardSize() !== fittedSize) fitCards()
      })
      observer.observe(board.value)
    }
    // Запасной шрифт другой ширины: когда загрузится свой, строк может стать больше. После ухода с поля grid пуст
    void document.fonts?.ready.then(fitCards)
  }

  watch(cards, fitCards, { flush: 'post' })
  onBeforeUnmount(() => observer?.disconnect())

  return { startCardFit }
}
