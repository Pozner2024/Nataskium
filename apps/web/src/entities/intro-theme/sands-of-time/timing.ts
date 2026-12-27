// Хронология интро в секундах: по ней идут камера, превращения и звук (scripts/sands-of-time-sounds.ts)
export const DURATION = 8
// С этого момента волна расходится и появляется карточка задания
export const HANDOFF_SECONDS = 7.25
export const DIVE = { from: 0.3, to: 1.9 } as const

export const ERAS = ['hourglass', 'pyramid', 'temple', 'castle', 'locomotive', 'wave'] as const
export type Era = typeof ERAS[number]

// Песок эпохи превращается в следующую; между превращениями сооружение стоит
export const MORPHS = [
  { to: 'pyramid', from: 1.18, until: 2.22 },
  { to: 'temple', from: 2.35, until: 3.6 },
  { to: 'castle', from: 3.75, until: 4.95 },
  { to: 'locomotive', from: 5.1, until: 6.2 },
  { to: 'wave', from: 6.35, until: 7.2 },
] as const satisfies readonly { to: Era; from: number; until: number }[]

export const PARTING = { from: 7.05, until: 7.95 } as const

export function smooth(from: number, to: number, value: number): number {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return part * part * (3 - 2 * part)
}

// Какое превращение идёт: номер эпохи, из которой уходит песок, и его доля 0–1
export function morphAt(seconds: number): { index: number; progress: number } {
  let index = 0
  MORPHS.forEach((morph, i) => {
    if (seconds >= morph.from) index = i
  })
  const { from, until } = MORPHS[index]!
  return { index, progress: Math.min(1, Math.max(0, (seconds - from) / (until - from))) }
}

// Куда идёт песчаный фронт превращения: 0 — песок льётся сверху (часы → пирамида)
export function sweepOf(index: number): number {
  return [0, 1, -1, 1, 1][index]!
}

// Последний раз песок стоит перед волной: позже подменять черновик мелким песком негде
export const REFINE_UNTIL = MORPHS[MORPHS.length - 1]!.from
