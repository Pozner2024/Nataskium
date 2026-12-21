import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  RANK_ORDER_ACTIVITY,
  type RankOrderInput,
  introThemeKeySchema,
  rankOrderContentSchema,
  rankOrderInputSchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { RankOrderRepository, StoredRankOrder } from '../types'

const RANK_ORDER_SELECT = {
  id: true,
  title: true,
  shareToken: true,
  joinCode: true,
  isPublic: true,
  showAnswers: true,
  gradingScale: true,
  customGradingScale: true,
  groupSlug: true,
  timerMode: true,
  timeLimitSeconds: true,
  introTheme: true,
  questions: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.QuizSelect

type RankOrderRow = Prisma.QuizGetPayload<{ select: typeof RANK_ORDER_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredRankOrder(row: RankOrderRow): StoredRankOrder {
  const content = rankOrderContentSchema.safeParse(row.questions)
  if (!content.success) throw new Error(`Stored rank order ${row.id} does not match the rank order content schema`)

  const parsed = rankOrderInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    prompt: content.data.prompt,
    startLabel: content.data.startLabel,
    endLabel: content.data.endLabel,
    items: content.data.items,
  })
  if (!parsed.success) throw new Error(`Stored rank order ${row.id} does not match the rank order schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: RankOrderInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: {
      prompt: input.prompt,
      startLabel: input.startLabel,
      endLabel: input.endLabel,
      items: input.items,
    },
  }
}

export function makeRankOrderRepository(prisma: Prisma.TransactionClient): RankOrderRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: RANK_ORDER_ACTIVITY, deletedAt: null },
        select: RANK_ORDER_SELECT,
      })
      return row === null ? null : toStoredRankOrder(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: RANK_ORDER_ACTIVITY, shareToken, joinCode, isPublic, ...toColumns(input) },
          select: RANK_ORDER_SELECT,
        })
        return toStoredRankOrder(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: RANK_ORDER_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: RANK_ORDER_SELECT,
      })
      return row === undefined ? null : toStoredRankOrder(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: RANK_ORDER_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: RANK_ORDER_ACTIVITY, deletedAt: null },
        select: RANK_ORDER_SELECT,
      })
      return row === null ? null : toStoredRankOrder(row)
    },
  }
}
