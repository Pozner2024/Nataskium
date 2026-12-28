// Хронология интро в секундах: по ней идут камера, рост и звук (scripts/crystallization-sounds.ts)
export const DURATION = 8
// С этого момента сквозь грань проступает задание
export const HANDOFF_SECONDS = 7.35
export const DROP = { release: 0.35, impact: 0.8, calm: 1.75 } as const
// Ускоренная съёмка: свет в лаборатории медленно сдвигается, раствор испаряется
export const LAPSE = { from: 1.7, until: 5.4 } as const
export const EVAPORATION = { from: 2.9, until: 5.1 } as const
export const GROWN = 4.9
export const THROUGH = { from: 7.15, until: 7.8 } as const

export function smooth(from: number, to: number, value: number): number {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return part * part * (3 - 2 * part)
}
