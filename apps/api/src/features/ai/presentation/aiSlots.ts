import { type ConcurrencySlots, makeConcurrencySlots } from '../../../shared/utils'
import type { AiSlotLimits } from '../types'

export function makeAiSlots({ total, perTeacher }: AiSlotLimits): ConcurrencySlots {
  return makeConcurrencySlots({ total, perKey: perTeacher })
}
