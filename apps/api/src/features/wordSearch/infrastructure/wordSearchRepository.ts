import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  DEFAULT_INTRO_THEME_KEY,
  WORD_SEARCH_ACTIVITY,
  type WordSearchInput,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
  wordSearchInputSchema,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { StoredWordSearch, WordSearchRepository } from '../types'

const WORD_SEARCH_SELECT = {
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

type WordSearchRow = Prisma.QuizGetPayload<{ select: typeof WORD_SEARCH_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredWordSearch(row: WordSearchRow): StoredWordSearch {
  const parsed = wordSearchInputSchema.safeParse({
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
  if (!parsed.success) throw new Error(`Stored word search ${row.id} does not match the word search schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: WordSearchInput) {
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

export function makeWordSearchRepository(prisma: Prisma.TransactionClient): WordSearchRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: WORD_SEARCH_ACTIVITY, deletedAt: null },
        select: WORD_SEARCH_SELECT,
      })
      return row === null ? null : toStoredWordSearch(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: WORD_SEARCH_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: WORD_SEARCH_SELECT,
        })
        return toStoredWordSearch(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: WORD_SEARCH_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: WORD_SEARCH_SELECT,
      })
      return row === undefined ? null : toStoredWordSearch(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: WORD_SEARCH_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: WORD_SEARCH_ACTIVITY, deletedAt: null },
        select: WORD_SEARCH_SELECT,
      })
      return row === null ? null : toStoredWordSearch(row)
    },
  }
}
