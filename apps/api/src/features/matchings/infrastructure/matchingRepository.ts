import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  MATCHING_ACTIVITY,
  type MatchingInput,
  introThemeKeySchema,
  matchingInputSchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { MatchingRepository, StoredMatching } from '../types'

const MATCHING_SELECT = {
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
  updatedAt: true,
} satisfies Prisma.QuizSelect

type MatchingRow = Prisma.QuizGetPayload<{ select: typeof MATCHING_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

// Пары лежат в колонке questions (ADR-0013). Строка, не прошедшая схему, — рассинхрон данных и кода: 500
function toStoredMatching(row: MatchingRow): StoredMatching {
  const parsed = matchingInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    pairs: row.questions,
  })
  if (!parsed.success) throw new Error(`Stored matching ${row.id} does not match the matching schema`)

  return { ...parsed.data, id: row.id, shareToken: row.shareToken, joinCode: row.joinCode, updatedAt: row.updatedAt }
}

function toColumns(input: MatchingInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.pairs,
  }
}

export function makeMatchingRepository(prisma: Prisma.TransactionClient): MatchingRepository {
  return {
    // Намеренно без фильтра по типу: лимит заданий общий на все типы
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({ where: { id, teacherId, type: MATCHING_ACTIVITY, deletedAt: null }, select: MATCHING_SELECT })
      return row === null ? null : toStoredMatching(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: MATCHING_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: MATCHING_SELECT,
        })
        return toStoredMatching(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: MATCHING_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: MATCHING_SELECT,
      })
      return row === undefined ? null : toStoredMatching(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: MATCHING_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, type: MATCHING_ACTIVITY, deletedAt: null }, select: MATCHING_SELECT })
      return row === null ? null : toStoredMatching(row)
    },
  }
}
