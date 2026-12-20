import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  FLIP_PAIRS_ACTIVITY,
  type FlipPairsInput,
  flipPairsInputSchema,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import type { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { FlipPairsRepository, StoredFlipPairs } from '../types'

const FLIP_PAIRS_SELECT = {
  id: true,
  title: true,
  shareToken: true,
  joinCode: true,
  isPublic: true,
  showAnswers: true,
  gradingScale: true,
  groupSlug: true,
  timerMode: true,
  timeLimitSeconds: true,
  introTheme: true,
  questions: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.QuizSelect

type FlipPairsRow = Prisma.QuizGetPayload<{ select: typeof FLIP_PAIRS_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredFlipPairs(row: FlipPairsRow): StoredFlipPairs {
  const parsed = flipPairsInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    cards: row.questions,
  })
  if (!parsed.success) throw new Error(`Stored flip pairs ${row.id} does not match the flip pairs schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: FlipPairsInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    gradingScale: input.gradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.cards,
  }
}

export function makeFlipPairsRepository(prisma: Prisma.TransactionClient): FlipPairsRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: FLIP_PAIRS_ACTIVITY, deletedAt: null },
        select: FLIP_PAIRS_SELECT,
      })
      return row === null ? null : toStoredFlipPairs(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: FLIP_PAIRS_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: FLIP_PAIRS_SELECT,
        })
        return toStoredFlipPairs(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: FLIP_PAIRS_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: FLIP_PAIRS_SELECT,
      })
      return row === undefined ? null : toStoredFlipPairs(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: FLIP_PAIRS_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: FLIP_PAIRS_ACTIVITY, deletedAt: null },
        select: FLIP_PAIRS_SELECT,
      })
      return row === null ? null : toStoredFlipPairs(row)
    },
  }
}
