import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  FILL_BLANKS_ACTIVITY,
  type FillBlanksInput,
  fillBlanksContentSchema,
  fillBlanksInputSchema,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { FillBlanksRepository, StoredFillBlanks } from '../types'

const FILL_BLANKS_SELECT = {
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

type FillBlanksRow = Prisma.QuizGetPayload<{ select: typeof FILL_BLANKS_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

// Содержимое лежит в колонке questions как { segments, blanks }. Строка, не прошедшая схему, — рассинхрон данных и кода: 500
function toStoredFillBlanks(row: FillBlanksRow): StoredFillBlanks {
  const content = fillBlanksContentSchema.safeParse(row.questions)
  if (!content.success) throw new Error(`Stored fill-blanks ${row.id} does not match the fill-blanks schema`)

  const parsed = fillBlanksInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    segments: content.data.segments,
    blanks: content.data.blanks,
  })
  if (!parsed.success) throw new Error(`Stored fill-blanks ${row.id} does not match the fill-blanks schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: FillBlanksInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: { segments: input.segments, blanks: input.blanks },
  }
}

export function makeFillBlanksRepository(prisma: Prisma.TransactionClient): FillBlanksRepository {
  return {
    // Намеренно без фильтра по типу: лимит заданий общий на все типы
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({ where: { id, teacherId, type: FILL_BLANKS_ACTIVITY, deletedAt: null }, select: FILL_BLANKS_SELECT })
      return row === null ? null : toStoredFillBlanks(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: FILL_BLANKS_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: FILL_BLANKS_SELECT,
        })
        return toStoredFillBlanks(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: FILL_BLANKS_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: FILL_BLANKS_SELECT,
      })
      return row === undefined ? null : toStoredFillBlanks(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: FILL_BLANKS_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, type: FILL_BLANKS_ACTIVITY, deletedAt: null }, select: FILL_BLANKS_SELECT })
      return row === null ? null : toStoredFillBlanks(row)
    },
  }
}
