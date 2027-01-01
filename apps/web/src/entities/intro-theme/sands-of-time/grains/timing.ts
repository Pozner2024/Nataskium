// Хронология в секундах: по ней идут превращения и звук (scripts/sands-of-time-sounds.ts)
export const DURATION = 9
// С этого момента волна расходится и появляется карточка задания
export const HANDOFF_SECONDS = 8.25
export const PARTING = { from: 8.05, until: 8.95 } as const

// Фигуры слышны в эти промежутки; картинку ведёт score.ts
export const MORPHS = [
  { to: 'pyramid', from: 1.18, until: 2.28 },
  { to: 'temple', from: 2.44, until: 4 },
  { to: 'castle', from: 4.15, until: 5.52 },
  { to: 'locomotive', from: 5.68, until: 7.02 },
  { to: 'wave', from: 7.42, until: 8.24 },
] as const

export function smooth(from: number, to: number, value: number): number {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return part * part * (3 - 2 * part)
}
