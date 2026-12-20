import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  TRUE_FALSE_ACTIVITY,
  type TrueFalseInput,
  introThemeKeySchema,
  trueFalseInputSchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { TrueFalseRepository, StoredTrueFalse } from '../types'

const TRUE_FALSE_SELECT = {
  id: true,
  title: true,
  shareToken: true,
  joinCode: true,
  isPublic: true,
  showAnswers: true,
  shuffleQuestions: true,
  gradingScale: true,
  customGradingScale: true,
  groupSlug: true,
  timerMode: true,
  timeLimitSeconds: true,
  introTheme: true,
  questions: true,
  updatedAt: true,
} satisfies Prisma.QuizSelect

type TrueFalseRow = Prisma.QuizGetPayload<{ select: typeof TRUE_FALSE_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

// Утверждения лежат в колонке questions. Строка, не прошедшая схему, — рассинхрон данных и кода: 500
function toStoredTrueFalse(row: TrueFalseRow): StoredTrueFalse {
  const parsed = trueFalseInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    shuffleQuestions: row.shuffleQuestions,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    items: row.questions,
  })
  if (!parsed.success) throw new Error(`Stored true/false ${row.id} does not match the true/false schema`)

  return { ...parsed.data, id: row.id, shareToken: row.shareToken, joinCode: row.joinCode, updatedAt: row.updatedAt }
}

function toColumns(input: TrueFalseInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    shuffleQuestions: input.shuffleQuestions,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.items,
  }
}

export function makeTrueFalseRepository(prisma: Prisma.TransactionClient): TrueFalseRepository {
  return {
    // Намеренно без фильтра по типу: лимит заданий общий на все типы
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({ where: { id, teacherId, type: TRUE_FALSE_ACTIVITY, deletedAt: null }, select: TRUE_FALSE_SELECT })
      return row === null ? null : toStoredTrueFalse(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: TRUE_FALSE_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: TRUE_FALSE_SELECT,
        })
        return toStoredTrueFalse(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: TRUE_FALSE_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: TRUE_FALSE_SELECT,
      })
      return row === undefined ? null : toStoredTrueFalse(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: TRUE_FALSE_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, type: TRUE_FALSE_ACTIVITY, deletedAt: null }, select: TRUE_FALSE_SELECT })
      return row === null ? null : toStoredTrueFalse(row)
    },
  }
}
