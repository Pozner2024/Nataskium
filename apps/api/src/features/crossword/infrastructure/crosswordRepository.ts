import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  CROSSWORD_ACTIVITY,
  DEFAULT_INTRO_THEME_KEY,
  type CrosswordInput,
  crosswordInputSchema,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { CrosswordRepository, StoredCrossword } from '../types'

const CROSSWORD_SELECT = {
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

type CrosswordRow = Prisma.QuizGetPayload<{ select: typeof CROSSWORD_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredCrossword(row: CrosswordRow): StoredCrossword {
  const parsed = crosswordInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    content: row.questions,
  })
  if (!parsed.success) throw new Error(`Stored crossword ${row.id} does not match the crossword schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: CrosswordInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.content,
  }
}

export function makeCrosswordRepository(prisma: Prisma.TransactionClient): CrosswordRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: CROSSWORD_ACTIVITY, deletedAt: null },
        select: CROSSWORD_SELECT,
      })
      return row === null ? null : toStoredCrossword(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: CROSSWORD_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: CROSSWORD_SELECT,
        })
        return toStoredCrossword(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: CROSSWORD_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: CROSSWORD_SELECT,
      })
      return row === undefined ? null : toStoredCrossword(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: CROSSWORD_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: CROSSWORD_ACTIVITY, deletedAt: null },
        select: CROSSWORD_SELECT,
      })
      return row === null ? null : toStoredCrossword(row)
    },
  }
}
