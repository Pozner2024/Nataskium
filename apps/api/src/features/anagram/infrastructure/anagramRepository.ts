import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  ANAGRAM_ACTIVITY,
  DEFAULT_INTRO_THEME_KEY,
  type AnagramInput,
  anagramInputSchema,
  anagramItemsSchema,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { AnagramRepository, StoredAnagram } from '../types'

const ANAGRAM_SELECT = {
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

type AnagramRow = Prisma.QuizGetPayload<{ select: typeof ANAGRAM_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredAnagram(row: AnagramRow): StoredAnagram {
  const items = anagramItemsSchema.safeParse(row.questions)
  if (!items.success) throw new Error(`Stored anagram ${row.id} does not match the anagram schema`)

  const parsed = anagramInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    shuffleQuestions: row.shuffleQuestions,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    items: items.data,
  })
  if (!parsed.success) throw new Error(`Stored anagram ${row.id} does not match the anagram schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: AnagramInput) {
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

export function makeAnagramRepository(prisma: Prisma.TransactionClient): AnagramRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({ where: { id, teacherId, type: ANAGRAM_ACTIVITY, deletedAt: null }, select: ANAGRAM_SELECT })
      return row === null ? null : toStoredAnagram(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: ANAGRAM_ACTIVITY, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: ANAGRAM_SELECT,
        })
        return toStoredAnagram(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: ANAGRAM_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: ANAGRAM_SELECT,
      })
      return row === undefined ? null : toStoredAnagram(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: ANAGRAM_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, type: ANAGRAM_ACTIVITY, deletedAt: null }, select: ANAGRAM_SELECT })
      return row === null ? null : toStoredAnagram(row)
    },
  }
}
