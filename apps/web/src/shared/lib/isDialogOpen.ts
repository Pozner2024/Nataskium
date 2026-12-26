// Пока поверх игры открыто окно («Как играть», «Поделиться»), клавиши относятся к нему, а не к игре.
// У нативного <dialog> роли в разметке нет, поэтому проверяются оба вида окон
export function isDialogOpen(): boolean {
  return document.querySelector('dialog[open], [role="dialog"]') !== null
}
