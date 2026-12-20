import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  SHORT_ANSWER_ACTIVITY,
  type ShortAnswerInput,
  introThemeKeySchema,
  shortAnswerInputSchema,
  shortAnswerQuestionsSchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { ShortAnswerRepository, StoredShortAnswer } from '../types'

const SHORT_ANSWER_SELECT = {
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

type ShortAnswerRow = Prisma.QuizGetPayload<{ select: typeof SHORT_ANSWER_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredShortAnswer(row: ShortAnswerRow): StoredShortAnswer {
  const questions = shortAnswerQuestionsSchema.safeParse(row.questions)
  if (!questions.success) throw new Error(`Stored short answer ${row.id} does not match the short answer questions schema`)

  const parsed = shortAnswerInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    shuffleQuestions: row.shuffleQuestions,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    questions: questions.data,
  })
  if (!parsed.success) throw new Error(`Stored short answer ${row.id} does not match the short answer schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: ShortAnswerInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    shuffleQuestions: input.shuffleQuestions,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.questions,
  }
}

export function makeShortAnswerRepository(prisma: Prisma.TransactionClient): ShortAnswerRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: SHORT_ANSWER_ACTIVITY, deletedAt: null },
        select: SHORT_ANSWER_SELECT,
      })
      return row === null ? null : toStoredShortAnswer(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: SHORT_ANSWER_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: SHORT_ANSWER_SELECT,
        })
        return toStoredShortAnswer(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: SHORT_ANSWER_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: SHORT_ANSWER_SELECT,
      })
      return row === undefined ? null : toStoredShortAnswer(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: SHORT_ANSWER_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: SHORT_ANSWER_ACTIVITY, deletedAt: null },
        select: SHORT_ANSWER_SELECT,
      })
      return row === null ? null : toStoredShortAnswer(row)
    },
  }
}
