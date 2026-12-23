import { type ConcurrencySlots, makeConcurrencySlots } from '../../../shared/utils'
import type { AssistantSlotLimits } from '../types'

export function makeAssistantSlots({ total, perCaller }: AssistantSlotLimits): ConcurrencySlots {
  return makeConcurrencySlots({ total, perKey: perCaller })
}
