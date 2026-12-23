export type DragPoint = { x: number; y: number }
export type DragRect = { top: number; right: number; bottom: number; left: number }
export type ScrollZone = { top: number; bottom: number }

export function rectOf(element: Element | null): DragRect | null {
  if (!element) return null
  const { top, right, bottom, left } = element.getBoundingClientRect()
  return { top, right, bottom, left }
}

export function hasArea(rect: DragRect | null): rect is DragRect {
  return rect !== null && rect.right > rect.left && rect.bottom > rect.top
}

export function visibleRectOf(element: Element | null): DragRect | null {
  const rect = rectOf(element)
  return hasArea(rect) ? rect : null
}

export function contains(rect: DragRect, point: DragPoint): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

// Палец дрогнул — ещё не перетаскивание: иначе каждый тап по слову поднимал бы его
export function exceedsThreshold(start: DragPoint, current: DragPoint, threshold: number): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) >= threshold
}

// Сдвиг прокрутки за кадр: вверх — в полосе под верхней границей зоны, вниз — у нижнего края; ближе к краю быстрее.
// Над самой зоной (y < zone.top) прокрутки нет: там слово возвращают в верхний лоток
export function autoScrollStep(y: number, zone: ScrollZone, edge: number, maxStep: number): number {
  if (y < zone.top) return 0
  if (y < zone.top + edge) return -Math.ceil(maxStep * ((zone.top + edge - y) / edge))
  if (y > zone.bottom - edge) return Math.ceil(maxStep * Math.min(1, (y - (zone.bottom - edge)) / edge))
  return 0
}
