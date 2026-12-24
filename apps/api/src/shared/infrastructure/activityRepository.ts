import {
  type ActivityKind,
  DEFAULT_INTRO_THEME_KEY,
  introThemeKeySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import type { z } from 'zod'
import { Prisma } from '../../generated/prisma/client'
import type { ActivityRepository, ActivitySettings, StoredActivity, UngradedActivitySettings } from '../application'
import { activityRevisionFilter } from './activityRevisionFilter'
import { isForeignKeyViolation, isUniqueViolation } from './prismaErrors'

const ACTIVITY_SELECT = {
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

export type ActivityRow = Prisma.QuizGetPayload<{ select: typeof ACTIVITY_SELECT }>

// Всё, чем тип отличается в таблице quizzes. Схемы ввода строгие: лишнее поле в contentFromRow — ошибка чтения
export type ActivityStorage<Input> = {
  type: ActivityKind
  label: string
  inputSchema: z.ZodType<Input>
  // Тип всегда без оценки: собственной шкалы нет в его строгой схеме
  ungraded?: true
  contentFromRow: (row: ActivityRow) => Record<string, unknown>
  contentToColumns: (input: Input) => { questions: Prisma.InputJsonValue; shuffleQuestions?: boolean }
}

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

export function makeActivityRepository<Input extends UngradedActivitySettings & Partial<Pick<ActivitySettings, 'customGradingScale'>>>(
  prisma: Prisma.TransactionClient,
  { type, label, inputSchema, ungraded, contentFromRow, contentToColumns }: ActivityStorage<Input>,
): ActivityRepository<Input> {
  function toStored(row: ActivityRow): StoredActivity<Input> {
    const parsed = inputSchema.safeParse({
      title: row.title,
      ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
      showAnswers: row.showAnswers,
      gradingScale: row.gradingScale,
      ...(ungraded ? {} : { customGradingScale: row.customGradingScale }),
      group: row.groupSlug,
      timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
      introTheme: storedIntroThemeSchema.parse(row.introTheme),
      ...contentFromRow(row),
    })
    if (!parsed.success) throw new Error(`Stored ${label} ${row.id} does not match the ${label} schema`)

    return {
      ...parsed.data,
      id: row.id,
      shareToken: row.shareToken,
      joinCode: row.joinCode,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }
  }

  function toColumns(input: Input) {
    return {
      title: input.title,
      showAnswers: input.showAnswers,
      gradingScale: input.gradingScale,
      ...(ungraded ? {} : { customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale }),
      groupSlug: input.group,
      ...timerToColumns(input.timer),
      introTheme: input.introTheme,
      ...contentToColumns(input),
    }
  }

  return {
    // Намеренно без фильтра по типу: лимит заданий общий на все типы
    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({ where: { id, teacherId, type, deletedAt: null }, select: ACTIVITY_SELECT })
      return row === null ? null : toStored(row)
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: { teacherId, type, shareToken, joinCode, isPublic, folderId, ...toColumns(input) },
          select: ACTIVITY_SELECT,
        })
        return toStored(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...toColumns(input),
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
        },
        select: ACTIVITY_SELECT,
      })
      return row === undefined ? null : toStored(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, type, deletedAt: null }, select: ACTIVITY_SELECT })
      return row === null ? null : toStored(row)
    },
  }
}
