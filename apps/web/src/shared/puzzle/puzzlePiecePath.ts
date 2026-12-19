export const PUZZLE_CELL = 100

// Симметричный выступ. Соседи проходят общее ребро в обратных направлениях.
function edge(dx: number, dy: number, side: number): string {
  const point = (along: number, height: number) =>
    `${dx * along + dy * height * side} ${dy * along - dx * height * side}`

  if (!side) return `l${point(PUZZLE_CELL, 0)}`
  return [
    `l${point(35, 0)}`,
    `c${point(15, 0)} ${point(4, 6)} ${point(4, 11)}`,
    `c${point(0, 14)} ${point(22, 14)} ${point(22, 0)}`,
    `c${point(0, -5)} ${point(-11, -11)} ${point(4, -11)}`,
    `l${point(35, 0)}`,
  ].join(' ')
}

export function puzzlePiecePath(index: number, size: number): string {
  const row = Math.floor(index / size)
  const column = index % size
  const last = size - 1
  const horizontal = row % 2 === 0 ? 1 : -1
  const vertical = column % 2 === 0 ? 1 : -1
  return [
    `M${column * PUZZLE_CELL} ${row * PUZZLE_CELL}`,
    edge(1, 0, row === 0 ? 0 : -vertical),
    edge(0, 1, column === last ? 0 : horizontal),
    edge(-1, 0, row === last ? 0 : vertical),
    edge(0, -1, column === 0 ? 0 : -horizontal),
    'Z',
  ].join(' ')
}
