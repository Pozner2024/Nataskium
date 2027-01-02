import { activityRevisionFilter } from '../../../shared/infrastructure/activityRevisionFilter'
import { activitySummaryProjection } from '../../../shared/infrastructure/activitySummaryProjection'
import {
  DEFAULT_INTRO_THEME_KEY,
  QUIZ_ACTIVITY,
  TRASH_PAGE_SIZE,
  introThemeKeySchema,
  quizInputSchema,
  quizSummarySchema,
  timerFromColumns,
  timerToColumns,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../../generated/prisma/client'
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/infrastructure'
import { z } from 'zod'
import type { QuizListRow, QuizRepository, StoredQuiz, TrashedQuizListRow } from '../types'

const ANY_ACTIVITY_SELECT = {
  id: true,
  teacherId: true,
  type: true,
  title: true,
  showAnswers: true,
  shuffleQuestions: true,
  gradingScale: true,
  customGradingScale: true,
  groupSlug: true,
  timerMode: true,
  timeLimitSeconds: true,
  introTheme: true,
  questions: true,
  folderId: true,
  updatedAt: true,
} satisfies Prisma.QuizSelect

const QUIZ_SELECT = {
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

type QuizRow = Prisma.QuizGetPayload<{ select: typeof QUIZ_SELECT }>

const storedIntroThemeSchema = introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY)

// Строка, не прошедшая схему, — рассинхрон данных и кода: внутренняя ошибка (500), а не ошибка клиента.
// Стиль убрали из каталога — стиль по умолчанию, как в списках: старое задание не падает 500
function toStoredQuiz(row: QuizRow): StoredQuiz {
  const parsed = quizInputSchema.safeParse({
    title: row.title,
    ...(row.isPublic === false ? { hiddenFromLibrary: true } : {}),
    showAnswers: row.showAnswers,
    shuffleQuestions: row.shuffleQuestions,
    gradingScale: row.gradingScale,
    customGradingScale: row.customGradingScale,
    group: row.groupSlug,
    timer: timerFromColumns(row.timerMode, row.timeLimitSeconds),
    introTheme: storedIntroThemeSchema.parse(row.introTheme),
    questions: row.questions,
  })
  if (!parsed.success) throw new Error(`Stored quiz ${row.id} does not match the quiz schema`)

  return { ...parsed.data, id: row.id, shareToken: row.shareToken, joinCode: row.joinCode, updatedAt: row.updatedAt }
}

// Поля строки списка проверяются той же схемой, что и ответ: шкала из сырого запроса — просто строка.
// Стиль убрали из каталога — стиль по умолчанию, как в библиотеке: одно такое задание не должно ронять весь список
const listRowSchema = quizSummarySchema.omit({ thumbnail: true }).extend({
  introTheme: introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY),
  head: z.array(z.unknown()),
})

const trashedListRowSchema = listRowSchema.extend({
  deletedAt: z.coerce.date().transform((date) => date.toISOString()),
})

function toQuizListRow(row: unknown): QuizListRow {
  const parsed = listRowSchema.safeParse(row)
  if (!parsed.success) throw new Error('Stored quiz does not match the quiz summary schema')
  return parsed.data
}

function toTrashedQuizListRow(row: unknown): TrashedQuizListRow {
  const parsed = trashedListRowSchema.safeParse(row)
  if (!parsed.success) throw new Error('Stored trashed quiz does not match the trashed quiz summary schema')
  return parsed.data
}

// Методы с id и токеном видят только викторины (type = quiz): строки других типов (ADR-0013) схемой викторины
// не разбираются. Список, подсчёт и purge — намеренно по всем типам.
// Принимает и клиент транзакции: в ней викторина сохраняется вместе с привязкой картинок
export function makeQuizRepository(prisma: Prisma.TransactionClient): QuizRepository {
  return {
    // Вопросы (до ~160 КБ jsonb на викторину) не загружаются и не разбираются: количество считает база.
    // Prisma не умеет jsonb_array_length в select; запрос параметризован тегированным шаблоном.
    // Не массив — NULL, и строка не пройдёт схему (500), как и прежде при рассинхроне.
    // Для превью — только первые элементы содержимого (как в библиотеке), а не все вопросы
    async listByTeacher(teacherId) {
      const rows = await prisma.$queryRaw<unknown[]>`
        SELECT id::text AS id, type, title, share_token AS "shareToken", join_code AS "joinCode", public_number AS "publicNumber", grading_scale AS "gradingScale",
          folder_id::text AS "folderId",
          intro_theme AS "introTheme",
          ${activitySummaryProjection}
        FROM quizzes
        WHERE teacher_id = ${teacherId}::uuid AND deleted_at IS NULL
        ORDER BY created_at DESC
      `
      return rows.map(toQuizListRow)
    },

    async listTrashedByTeacher(teacherId, cursor) {
      const before = cursor === undefined
        ? Prisma.empty
        : Prisma.sql`AND (deleted_at, id) < (${cursor.deletedAt}::timestamptz, ${cursor.id}::uuid)`
      const rows = await prisma.$queryRaw<unknown[]>`
        SELECT id::text AS id, type, title, share_token AS "shareToken", join_code AS "joinCode", public_number AS "publicNumber", grading_scale AS "gradingScale",
          folder_id::text AS "folderId",
          deleted_at AS "deletedAt",
          intro_theme AS "introTheme",
          ${activitySummaryProjection}
        FROM (
          SELECT id, type, title, share_token, join_code, public_number, grading_scale, folder_id, deleted_at, intro_theme, questions
          FROM quizzes
          WHERE teacher_id = ${teacherId}::uuid AND deleted_at IS NOT NULL ${before}
          ORDER BY deleted_at DESC, id DESC
          LIMIT ${TRASH_PAGE_SIZE + 1}
        ) AS page
        ORDER BY deleted_at DESC, id DESC
      `
      return rows.map(toTrashedQuizListRow)
    },

    async countByTeacher(teacherId) {
      return prisma.quiz.count({ where: { teacherId, deletedAt: null } })
    },

    async findOwned(id, teacherId) {
      const row = await prisma.quiz.findFirst({ where: { id, teacherId, type: QUIZ_ACTIVITY, deletedAt: null }, select: QUIZ_SELECT })
      return row === null ? null : toStoredQuiz(row)
    },

    async findOwnedAny(id, teacherId) {
      return prisma.quiz.findFirst({ where: { id, teacherId, deletedAt: null }, select: ANY_ACTIVITY_SELECT })
    },

    async create(teacherId, input, shareToken, joinCode, isPublic = true, folderId) {
      try {
        const row = await prisma.quiz.create({
          data: {
            teacherId,
            type: QUIZ_ACTIVITY,
            shareToken,
            joinCode,
            isPublic,
            folderId,
            title: input.title,
            showAnswers: input.showAnswers,
            shuffleQuestions: input.shuffleQuestions,
            gradingScale: input.gradingScale,
            customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
            groupSlug: input.group,
            ...timerToColumns(input.timer),
            introTheme: input.introTheme,
            questions: input.questions,
          },
          select: QUIZ_SELECT,
        })
        return toStoredQuiz(row)
      } catch (error) {
        if (isUniqueViolation(error)) return null
        if (isForeignKeyViolation(error)) return 'referenceMissing'
        throw error
      }
    },

    async updateOwned(id, teacherId, input, expectedRevision) {
      const [row] = await prisma.quiz.updateManyAndReturn({
        where: { id, teacherId, type: QUIZ_ACTIVITY, deletedAt: null, updatedAt: activityRevisionFilter(expectedRevision) },
        data: {
          ...(input.hiddenFromLibrary === undefined ? {} : { isPublic: !input.hiddenFromLibrary }),
          title: input.title,
          showAnswers: input.showAnswers,
          shuffleQuestions: input.shuffleQuestions,
          gradingScale: input.gradingScale,
          customGradingScale: input.customGradingScale === null ? Prisma.DbNull : input.customGradingScale,
          groupSlug: input.group,
          ...timerToColumns(input.timer),
          introTheme: input.introTheme,
          questions: input.questions,
        },
        select: QUIZ_SELECT,
      })
      return row === undefined ? null : toStoredQuiz(row)
    },

    async softDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, type: QUIZ_ACTIVITY, deletedAt: null },
        data: { deletedAt: new Date() },
      })
      return count === 1
    },

    async restoreOwned(id, teacherId) {
      const { count } = await prisma.quiz.updateMany({
        where: { id, teacherId, deletedAt: { not: null } },
        data: { deletedAt: null },
      })
      return count === 1
    },

    async hardDeleteOwned(id, teacherId) {
      const { count } = await prisma.quiz.deleteMany({
        where: { id, teacherId, deletedAt: { not: null } },
      })
      return count === 1
    },

    async folderOwnedByTeacher(folderId, teacherId) {
      return (await prisma.folder.count({ where: { id: folderId, teacherId } })) === 1
    },

    async setFolderOwned(id, teacherId, folderId) {
      // Перенос не меняет содержимое: updatedAt остаётся прежним, ревизия в открытом редакторе не устаревает.
      const count = await prisma.$executeRaw`
        UPDATE quizzes SET folder_id = ${folderId}::uuid
        WHERE id = ${id}::uuid AND teacher_id = ${teacherId}::uuid AND deleted_at IS NULL
          AND (${folderId}::uuid IS NULL OR EXISTS (
            SELECT 1 FROM folders WHERE id = ${folderId}::uuid AND teacher_id = ${teacherId}::uuid
          ))
      `
      return count === 1
    },

    async purgeDeletedBefore(olderThan) {
      const { count } = await prisma.quiz.deleteMany({ where: { deletedAt: { lt: olderThan } } })
      return count
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    async findByShareToken(token) {
      const row = await prisma.quiz.findFirst({ where: { shareToken: token, type: QUIZ_ACTIVITY, deletedAt: null }, select: QUIZ_SELECT })
      return row === null ? null : toStoredQuiz(row)
    },

    async findShareTokenByJoinCode(joinCode) {
      const row = await prisma.quiz.findFirst({ where: { joinCode, deletedAt: null }, select: { shareToken: true } })
      return row === null ? null : row.shareToken
    },
  }
}
