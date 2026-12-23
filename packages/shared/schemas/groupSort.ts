import { z } from './zod'
import { playSwitchMetaShape } from './playSwitchMeta'
import { introThemeKeySchema } from './introTheme'
import { customGradingScaleResponseSchema, refineCustomGradingScale } from './customGradingScale'
import { joinCodeSchema, quizBaseSettingsSchema, quizIdSchema, quizTimerSchema, requiredText, shareTokenSchema, versionSchema } from './quiz'
import { quizResultSchema } from './quizResponses'

// Дублируются в CHECK quizzes_groupsort_questions_check
export const MIN_GROUP_SORT_GROUPS = 2
export const MAX_GROUP_SORT_GROUPS = 4
export const MIN_GROUP_SORT_ITEMS_PER_GROUP = 1
export const MAX_GROUP_SORT_ITEMS_PER_GROUP = 15
export const MIN_GROUP_SORT_TOTAL_ITEMS = 4
export const MAX_GROUP_SORT_TOTAL_ITEMS = 30
export const GROUP_SORT_GROUP_NAME_MAX_LENGTH = 60
export const GROUP_SORT_ITEM_TEXT_MAX_LENGTH = 100

// Нормализация ключа для проверки уникальности без учёта регистра, формы Unicode и лишних пробелов
export const groupSortKey = (text: string): string => text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

export const groupSortGroupSchema = z.strictObject({
  name: requiredText(GROUP_SORT_GROUP_NAME_MAX_LENGTH),
  items: z
    .array(requiredText(GROUP_SORT_ITEM_TEXT_MAX_LENGTH))
    .min(MIN_GROUP_SORT_ITEMS_PER_GROUP, `At least ${MIN_GROUP_SORT_ITEMS_PER_GROUP} item is required`)
    .max(MAX_GROUP_SORT_ITEMS_PER_GROUP, `At most ${MAX_GROUP_SORT_ITEMS_PER_GROUP} items are allowed`),
})

export const groupSortGroupsSchema = z
  .array(groupSortGroupSchema)
  .min(MIN_GROUP_SORT_GROUPS, `At least ${MIN_GROUP_SORT_GROUPS} groups are required`)
  .max(MAX_GROUP_SORT_GROUPS, `At most ${MAX_GROUP_SORT_GROUPS} groups are allowed`)
  .superRefine((groups, ctx) => {
    const seenGroups = new Set<string>()
    const seenItems = new Set<string>()
    let totalItems = 0

    groups.forEach((group, groupIndex) => {
      const groupNameKey = groupSortKey(group.name)
      if (seenGroups.has(groupNameKey)) {
        ctx.addIssue({ code: 'custom', path: [groupIndex, 'name'], message: 'Duplicate group name' })
      }
      seenGroups.add(groupNameKey)

      group.items.forEach((item, itemIndex) => {
        totalItems += 1
        const itemKey = groupSortKey(item)
        if (seenItems.has(itemKey)) {
          ctx.addIssue({ code: 'custom', path: [groupIndex, 'items', itemIndex], message: 'Duplicate item text' })
        }
        seenItems.add(itemKey)
      })
    })

    if (totalItems < MIN_GROUP_SORT_TOTAL_ITEMS) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: `At least ${MIN_GROUP_SORT_TOTAL_ITEMS} items total are required`,
      })
    }
    if (totalItems > MAX_GROUP_SORT_TOTAL_ITEMS) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: `At most ${MAX_GROUP_SORT_TOTAL_ITEMS} items total are allowed`,
      })
    }
  })

const groupSortSettingsSchema = quizBaseSettingsSchema

export const groupSortInputSchema = groupSortSettingsSchema
  .extend({ groups: groupSortGroupsSchema })
  .strict()
  .superRefine(refineCustomGradingScale)

// Ответ кабинета на create/get/update
export const groupSortResponseSchema = groupSortSettingsSchema.extend({
  id: quizIdSchema,
  shareToken: shareTokenSchema,
  joinCode: joinCodeSchema,
  customGradingScale: customGradingScaleResponseSchema,
  timer: quizTimerSchema,
  introTheme: introThemeKeySchema,
  groups: z
    .array(
      z.object({
        name: z.string(),
        items: z.array(z.string()).max(MAX_GROUP_SORT_ITEMS_PER_GROUP),
      }),
    )
    .max(MAX_GROUP_SORT_GROUPS),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

// Для ученика: только названия групп и перемешанные сервером карточки, без связей (.strict() блокирует утечку)
export const playGroupSortResponseSchema = z
  .object({
    type: z.literal('groupsort'),
    ...playSwitchMetaShape,
    title: z.string(),
    showAnswers: z.boolean(),
    version: z.string().min(1),
    timer: quizTimerSchema,
    introTheme: introThemeKeySchema,
    groups: z.array(z.string()).max(MAX_GROUP_SORT_GROUPS),
    items: z.array(z.string()).max(MAX_GROUP_SORT_TOTAL_ITEMS),
  })
  .strict()

export const playGroupSortAnswerSchema = z.strictObject({
  item: z.string().min(1).max(GROUP_SORT_ITEM_TEXT_MAX_LENGTH, { abort: true }),
  groupIndex: z.number().int().min(0).max(MAX_GROUP_SORT_GROUPS - 1).nullable(),
})

export const playGroupSortFinishInputSchema = z
  .object({
    version: versionSchema,
    answers: z
      .array(playGroupSortAnswerSchema)
      .min(MIN_GROUP_SORT_TOTAL_ITEMS)
      .max(MAX_GROUP_SORT_TOTAL_ITEMS)
      .refine((answers) => {
        const seen = new Set<string>()
        for (const answer of answers) {
          const key = groupSortKey(answer.item)
          if (seen.has(key)) return false
          seen.add(key)
        }
        return true
      }, 'Items must be unique'),
  })
  .strict()

// review приходит только при showAnswers: статус и правильная группа для каждой карточки
export const playGroupSortFinishResponseSchema = z.object({
  result: quizResultSchema,
  review: z
    .array(
      z.object({
        item: z.string(),
        correct: z.boolean(),
        correctGroupIndex: z.number().int().min(0).max(MAX_GROUP_SORT_GROUPS - 1),
      }),
    )
    .max(MAX_GROUP_SORT_TOTAL_ITEMS)
    .optional(),
})

export type GroupSortGroup = z.infer<typeof groupSortGroupSchema>
export type GroupSortInput = z.infer<typeof groupSortInputSchema>
export type GroupSortResponse = z.infer<typeof groupSortResponseSchema>
export type PlayGroupSortResponse = z.infer<typeof playGroupSortResponseSchema>
export type PlayGroupSortAnswer = z.infer<typeof playGroupSortAnswerSchema>
export type PlayGroupSortFinishInput = z.infer<typeof playGroupSortFinishInputSchema>
export type PlayGroupSortFinishResponse = z.infer<typeof playGroupSortFinishResponseSchema>
