import { z } from './zod'
import { activityKindSchema } from './activity'

export const playSwitchMetaShape = {
  originalType: activityKindSchema.optional(),
  compatibleTemplates: z.array(activityKindSchema).optional(),
}
