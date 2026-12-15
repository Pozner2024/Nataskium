import { z } from 'zod'
import {
  CROSSWORD_ACTIVITY,
  DEFAULT_INTRO_THEME_KEY,
  FILL_BLANKS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  LIBRARY_THUMBNAIL_DEFINITIONS,
  LIBRARY_THUMBNAIL_GROUPS,
  LIBRARY_THUMBNAIL_SEGMENTS,
  LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE,
  MISSING_LETTERS_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  activityKindSchema,
  introThemeKeySchema,
} from '@nataskium/shared/schemas'
import { Prisma, type PrismaClient } from '../../../generated/prisma/client'
import type { LibraryQuizListRow, LibraryRepository } from '../types'

// Одно условие публичности на все запросы: удалённое учителем, скрытое модерацией и непубличное не видны нигде
const PUBLIC_WHERE = { isPublic: true, deletedAt: null, moderationHiddenAt: null } satisfies Prisma.QuizWhereInput
// То же условие для сырого запроса списка — менять только вместе с PUBLIC_WHERE
const PUBLIC_SQL = Prisma.sql`is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL`

// Строка сырого запроса списка; questionCount или head NULL (questions не массив) — рассинхрон данных: внутренняя ошибка (500)
const listRowSchema = z.object({
  number: z.number().int(),
  type: activityKindSchema,
  title: z.string(),
  groupSlug: z.string(),
  graded: z.boolean(),
  createdAt: z.date(),
  questionCount: z.number().int().min(0),
  // Стиль убрали из каталога — стиль по умолчанию, как в игре: одно такое задание не должно ронять всю страницу
  introTheme: introThemeKeySchema.catch(DEFAULT_INTRO_THEME_KEY),
  head: z.array(z.unknown()),
})

// Для «Взять себе»: полное содержимое задания. Результат публичным не отдаётся — только копируется учителю
const COPY_SELECT = {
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
  updatedAt: true,
} satisfies Prisma.QuizSelect

// Поиск — подстрока в ILIKE: % и _ из запроса иначе работали бы как шаблоны.
// Обратная косая — экранирующий символ LIKE в Postgres по умолчанию
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

function toListRow(row: unknown): LibraryQuizListRow {
  const parsed = listRowSchema.safeParse(row)
  if (!parsed.success) throw new Error('Library quiz does not match the list row schema')
  return parsed.data
}

// Тип вне ACTIVITY_KINDS — рассинхрон данных и кода (CHECK quizzes_type_check): внутренняя ошибка (500)
function parseType(type: string) {
  const parsed = activityKindSchema.safeParse(type)
  if (!parsed.success) throw new Error('Library quiz has an unknown type')
  return parsed.data
}

// Задания всех типов: «Взять себе» ветвится по type в use-case
export function makeLibraryRepository(prisma: PrismaClient): LibraryRepository {
  return {
    async listGroups() {
      return prisma.libraryGroup.findMany({ select: { slug: true, names: true }, orderBy: { sortOrder: 'asc' } })
    },

    async groupExists(slug) {
      return (await prisma.libraryGroup.count({ where: { slug } })) === 1
    },

    // Вопросы (до ~160 КБ jsonb на задание) не загружаются и не разбираются: количество считает база.
    // Prisma не умеет jsonb_array_length в select. Все значения — параметры тегированного шаблона, фильтры —
    // фрагменты Prisma.sql. Набор полей явный: id, teacher_id и share_token в публичный ответ не попадают.
    // Сначала страница (только id), затем количество вопросов для её строк: иначе база распаковывала бы jsonb
    // всех публичных заданий до сортировки
    async list({ group, q, type, offset, limit }) {
      // Превью: только первые элементы содержимого — для сопоставления и заполнения пропусков до трёх элементов, остальным хватает одного
      const headPath = `$[0 to ${LIBRARY_THUMBNAIL_DEFINITIONS - 1}]`
      const segmentsPath = `$[0 to ${LIBRARY_THUMBNAIL_SEGMENTS - 1}]`
      const groupsPath = `$[0 to ${LIBRARY_THUMBNAIL_GROUPS - 1}]`
      const wordSearchRowsPath = `$[0 to ${LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE - 1}]`
      const byGroup = group === undefined ? Prisma.empty : Prisma.sql`AND group_slug = ${group}`
      const byTitle = q === undefined ? Prisma.empty : Prisma.sql`AND title ILIKE ${`%${escapeLike(q)}%`}`
      const byType = type === undefined ? Prisma.empty : Prisma.sql`AND type = ${type}`
      const rows = await prisma.$queryRaw<unknown[]>`
        WITH page AS (
          SELECT id FROM quizzes
          WHERE ${PUBLIC_SQL} ${byGroup} ${byTitle} ${byType}
          ORDER BY created_at DESC, id DESC
          OFFSET ${offset} LIMIT ${limit}
        )
        SELECT q.public_number AS number, q.type, q.title, q.group_slug AS "groupSlug",
          q.grading_scale IS NOT NULL AS graded, q.created_at AS "createdAt",
          CASE
            WHEN q.type = ${FILL_BLANKS_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND jsonb_typeof(q.questions->'blanks') = 'array'
              THEN jsonb_array_length(q.questions->'blanks')
            WHEN q.type IN (${CROSSWORD_ACTIVITY}, ${WORD_SEARCH_ACTIVITY})
              AND jsonb_typeof(q.questions) = 'object'
              AND jsonb_typeof(q.questions->'words') = 'array'
              THEN jsonb_array_length(q.questions->'words')
            WHEN q.type = ${RANK_ORDER_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND jsonb_typeof(q.questions->'items') = 'array'
              THEN jsonb_array_length(q.questions->'items')
            WHEN q.type = ${MISSING_LETTERS_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND q.questions->>'format' = 'text'
              AND jsonb_typeof(q.questions->'gaps') = 'array'
              THEN jsonb_array_length(q.questions->'gaps')
            WHEN q.type = ${MISSING_LETTERS_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND q.questions->>'format' = 'words'
              AND jsonb_typeof(q.questions->'items') = 'array'
              THEN jsonb_array_length(jsonb_path_query_array(q.questions, '$.items[*].gaps[*]'))
            WHEN q.type = ${GROUP_SORT_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'array'
              THEN jsonb_array_length(jsonb_path_query_array(q.questions, '$[*].items[*]'))
            WHEN q.type NOT IN (${FILL_BLANKS_ACTIVITY}, ${CROSSWORD_ACTIVITY}, ${WORD_SEARCH_ACTIVITY}, ${RANK_ORDER_ACTIVITY}, ${MISSING_LETTERS_ACTIVITY})
              AND jsonb_typeof(q.questions) = 'array'
              THEN jsonb_array_length(q.questions)
          END AS "questionCount",
          q.intro_theme AS "introTheme",
          CASE
            WHEN q.type = ${FILL_BLANKS_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND jsonb_typeof(q.questions->'segments') = 'array'
              THEN jsonb_path_query_array(q.questions->'segments', ${segmentsPath}::jsonpath)
            WHEN q.type = ${CROSSWORD_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND jsonb_typeof(q.questions->'words') = 'array'
              THEN jsonb_path_query_array(q.questions->'words', '$[0]'::jsonpath)
            WHEN q.type = ${WORD_SEARCH_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND jsonb_typeof(q.questions->'grid') = 'array'
              THEN jsonb_path_query_array(q.questions->'grid', ${wordSearchRowsPath}::jsonpath)
            WHEN q.type = ${RANK_ORDER_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              THEN jsonb_build_array(
                jsonb_build_object(
                  'prompt', COALESCE(q.questions->'prompt', '""'::jsonb),
                  'startLabel', COALESCE(q.questions->'startLabel', '""'::jsonb),
                  'endLabel', COALESCE(q.questions->'endLabel', '""'::jsonb)
                )
              )
            WHEN q.type = ${MISSING_LETTERS_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND q.questions->>'format' = 'words'
              AND jsonb_typeof(q.questions->'items') = 'array'
              THEN jsonb_build_array(
                jsonb_build_object('format', 'words', 'item', q.questions->'items'->0)
              )
            WHEN q.type = ${MISSING_LETTERS_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'object'
              AND q.questions->>'format' = 'text'
              THEN jsonb_build_array(
                jsonb_build_object(
                  'format', 'text',
                  'text', COALESCE(q.questions->'text', '""'::jsonb),
                  'gaps', COALESCE(q.questions->'gaps', '[]'::jsonb)
                )
              )
            WHEN q.type = ${GROUP_SORT_ACTIVITY}
              AND jsonb_typeof(q.questions) = 'array'
              THEN jsonb_path_query_array(q.questions, ${groupsPath}::jsonpath)
            WHEN q.type NOT IN (${FILL_BLANKS_ACTIVITY}, ${CROSSWORD_ACTIVITY}, ${WORD_SEARCH_ACTIVITY}, ${RANK_ORDER_ACTIVITY}, ${MISSING_LETTERS_ACTIVITY})
              AND jsonb_typeof(q.questions) = 'array'
              THEN jsonb_path_query_array(q.questions, ${headPath}::jsonpath)
          END AS head
        FROM quizzes q JOIN page USING (id)
        ORDER BY q.created_at DESC, q.id DESC
      `
      return rows.map(toListRow)
    },

    // shareToken — только для вызова игры на сервере, в ответы не попадает
    async findPlayableShareToken(number) {
      const row = await prisma.quiz.findFirst({ where: { ...PUBLIC_WHERE, publicNumber: number }, select: { shareToken: true } })
      return row?.shareToken ?? null
    },

    async findForCopy(number) {
      const row = await prisma.quiz.findFirst({ where: { ...PUBLIC_WHERE, publicNumber: number }, select: COPY_SELECT })
      return row === null ? null : { ...row, type: parseType(row.type) }
    },
  }
}
