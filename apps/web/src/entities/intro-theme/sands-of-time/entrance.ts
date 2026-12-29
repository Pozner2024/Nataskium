import type { IntroEntrance } from '../types'
import { createTimedEntrance } from '../entrances/timedEntrance'

// Волна расходится, и в просвете проявляется карточка
export function createSandsOfTimeEntrance(stage: HTMLElement): IntroEntrance {
  return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.sands-of-time-scene__canvas')?.dataset.sandsEnd || 0))
}
