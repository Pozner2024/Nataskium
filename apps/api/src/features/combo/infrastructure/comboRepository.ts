import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import {
  COMBO_ACTIVITY,
  DEFAULT_INTRO_THEME_KEY,
  type ComboInput,
  comboBlocksSchema,
  comboInputSchema,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import type { ComboRepository, StoredCombo } from '../types'

const COMBO_SELECT = {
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

type ComboRow = Prisma.QuizGetPayload<{ select: typeof COMBO_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

function toStoredCombo(row: ComboRow): StoredCombo {
  const blocks = comboBlocksSchema.safeParse(row.questions)
  if (!blocks.success) throw new Error(`Stored combo ${row.id} does not match the combo blocks schema`)

  const parsed = comboInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    shuffleQuestions: row.shuffleQuestions,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    blocks: blocks.data,
  })
  if (!parsed.success) throw new Error(`Stored combo ${row.id} does not match the combo schema`)

  return {
    ...parsed.data,
    id: row.id,
    shareToken: row.shareToken,
    joinCode: row.joinCode,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toColumns(input: ComboInput) {
  return {
    title: input.title,
    showAnswers: input.showAnswers,
    shuffleQuestions: input.shuffleQuestions,
    gradingScale: input.gradingScale,
    customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
    groupSlug: input.group,
    ...timerToColumns(input.timer),
    introTheme: input.introTheme,
    questions: input.blocks,
  }
}

export function makeComboRepository(prisma: Prisma.TransactionClient): ComboRepository {
  return {
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({
        where: { id, teacherId, type: COMBO_ACTIVITY, deletedAt: null },
        select: COMBO_SELECT,
      })
      return row === null ? null : toStoredCombo(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type: COMBO_ACTIVITY, shareToken, joinCode, isPublic, ...toColumns(input) },
          select: COMBO_SELECT,
        })
        return toStoredCombo(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: COMBO_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: COMBO_SELECT,
      })
      return row === undefined ? null : toStoredCombo(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: COMBO_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({
        where: { shareToken: token, type: COMBO_ACTIVITY, deletedAt: null },
        select: COMBO_SELECT,
      })
      return row === null ? null : toStoredCombo(row)
    },
  }
}
