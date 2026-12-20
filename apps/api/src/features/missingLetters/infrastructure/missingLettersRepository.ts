import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  MISSING_LETTERS_ACTIVITY,
  type MissingLettersInput,
  introThemeKeySchema,
  missingLettersContentSchema,
  missingLettersInputSchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { MissingLettersRepository, StoredMissingLetters } from '../types'

const MISSING_LETTERS_SELECT = {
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
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.QuizSelect

type MissingLettersRow = Prisma.QuizGetPayload<{ select: typeof MISSING_LETTERS_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredMissingLetters(row: MissingLettersRow): StoredMissingLetters {
  const content = missingLettersContentSchema.safeParse(row.questions)
  if (!content.success) {
    throw new Error(`Stored missing letters ${row.id} does not match the missing letters content schema`)
  }

  const parsed = missingLettersInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    shuffleQuestions: content.data.format === 'text' ? false : row.shuffleQuestions,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    content: content.data,
  })
  if (!parsed.success) {
    throw new Error(`Stored missing letters ${row.id} does not match the missing letters schema`)
  }

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: MissingLettersInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    shuffleQuestions: input.content.format === 'text' ? false : input.shuffleQuestions,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.content,
  }
}

export function makeMissingLettersRepository(prisma: Prisma.TransactionClient): MissingLettersRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: MISSING_LETTERS_ACTIVITY, deletedAt: null },
        select: MISSING_LETTERS_SELECT,
      })
      return row === null ? null : toStoredMissingLetters(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: MISSING_LETTERS_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: MISSING_LETTERS_SELECT,
        })
        return toStoredMissingLetters(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: MISSING_LETTERS_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: MISSING_LETTERS_SELECT,
      })
      return row === undefined ? null : toStoredMissingLetters(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: MISSING_LETTERS_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: MISSING_LETTERS_ACTIVITY, deletedAt: null },
        select: MISSING_LETTERS_SELECT,
      })
      return row === null ? null : toStoredMissingLetters(row)
    },
  }
}
