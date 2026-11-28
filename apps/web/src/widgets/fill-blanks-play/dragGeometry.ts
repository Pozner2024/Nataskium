import type { DropTarget, Point } from './types'

export type Rect = { top: number; right: number; bottom: number; left: number }

export function contains(rect: Rect, point: Point): boolean {
  return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
}

function hasArea(rect: Rect | null): rect is Rect {
  return rect !== null && rect.right > rect.left && rect.bottom > rect.top
}

// Палец дрогнул — ещё не перетаскивание: иначе каждый тап по слову поднимал бы его
export function exceedsThreshold(start: Point, current: Point, threshold: number): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) >= threshold
}

// Лоток проверяется первым: пропуски, уехавшие под липкий лоток, под пальцем не видны и целью быть не должны.
// Нижняя полоса footer проверяется следующей: на широком экране текст под ней тоже не должен ловить сброс
export function hitTarget(
  point: Point,
  tray: Rect | null,
  blanks: readonly (Rect | null)[],
  footer: Rect | null = null,
): DropTarget | null {
  if (hasArea(tray) && contains(tray, point)) return { kind: 'tray' }
  if (hasArea(footer) && contains(footer, point)) return null
  const index = blanks.findIndex((rect) => hasArea(rect) && contains(rect, point))
  return index === -1 ? null : { kind: 'blank', index }
}

// Сдвиг прокрутки за кадр: вверх — в полосе под верхней границей зоны, вниз — у нижнего края; ближе к краю быстрее.
// Над самой зоной (y < zone.top) прокрутки нет: там слово возвращают в верхний лоток
export function autoScrollStep(y: number, zone: { top: number; bottom: number }, edge: number, maxStep: number): number {
  if (y < zone.top) return 0
  if (y < zone.top + edge) return -Math.ceil(maxStep * ((zone.top + edge - y) / edge))
  if (y > zone.bottom - edge) return Math.ceil(maxStep * Math.min(1, (y - (zone.bottom - edge)) / edge))
  return 0
}
