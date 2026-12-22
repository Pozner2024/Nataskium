import { splitByGaps } from '@nataskium/shared/missing-letters'
import {
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  FLIP_PAIRS_ACTIVITY,
  PUZZLE_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  LIBRARY_THUMBNAIL_ANAGRAM_LETTERS,
  LIBRARY_THUMBNAIL_COMBO_KINDS,
  LIBRARY_THUMBNAIL_DEFINITIONS,
  LIBRARY_THUMBNAIL_FLIP_PAIRS_CARDS,
  LIBRARY_THUMBNAIL_GROUPS,
  LIBRARY_THUMBNAIL_MISSING_LETTERS_SEGMENTS,
  LIBRARY_THUMBNAIL_OPTION_MAX_LENGTH,
  LIBRARY_THUMBNAIL_OPTIONS,
  LIBRARY_THUMBNAIL_SEGMENTS,
  LIBRARY_THUMBNAIL_TEXT_MAX_LENGTH,
  LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE,
  type ActivityKind,
  type LibraryThumbnail,
  MATCHING_ACTIVITY,
  MIN_RANK_ORDER_ITEMS,
  MIN_WORD_SEARCH_WORDS,
  MISSING_LETTERS_ACTIVITY,
  QUIZ_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  TRUE_FALSE_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
  anagramItemSchema,
  clipThumbnailText,
  comboBlockSchema,
  crosswordPlacedWordSchema,
  flipPairsCardSchema,
  groupSortGroupSchema,
  matchingPairSchema,
  missingLettersGapSchema,
  missingLettersWordItemSchema,
  puzzleContentSchema,
  quizQuestionSchema,
  shortAnswerQuestionSchema,
  trueFalseItemSchema,
} from '@nataskium/shared/schemas'
import { z } from 'zod'
import { assertNever } from '../utils'

// Адрес картинки по id; null — хранилище не настроено. Связывание с хранилищем — в app.ts
export type ImageUrl = (imageId: string) => string | null

// Строка задания для превью: тип, первые элементы содержимого (head) и число вопросов/пропусков. Вопросы целиком не загружаются
export type ThumbnailSource = { type: ActivityKind; head: unknown[]; questionCount: number }

const MIN_FILL_BLANKS_THUMBNAIL_SEGMENTS = 2

const clipText = (text: string) => clipThumbnailText(text, LIBRARY_THUMBNAIL_TEXT_MAX_LENGTH)

// Поэлементные схемы, а не схемы всего задания: у тех min на число вопросов, а здесь только начало.
// null — начало не прошло схему: битое задание показывается без превью, как и раньше не ломая список
function parseHead<T extends z.ZodType>(row: ThumbnailSource, element: T): z.infer<T>[] | null {
  const parsed = z.array(element).safeParse(row.head)
  return parsed.success ? parsed.data : null
}

// Превью одно для библиотеки и «Моих заданий». Поля собираются явно: правильные ответы и слова сопоставления
// не должны попасть в публичный ответ ни при каких правках.
// У сопоставления только определения, у заполнения пропусков — только первые сегменты текста (ADR-0013, ADR-0017)
export function toActivityThumbnail(row: ThumbnailSource, imageUrl: ImageUrl): LibraryThumbnail | null {
  if (row.head.length === 0) return null
  switch (row.type) {
    case MATCHING_ACTIVITY: {
      const pairs = parseHead(row, matchingPairSchema)
      if (pairs === null) return null
      return { type: MATCHING_ACTIVITY, definitions: pairs.slice(0, LIBRARY_THUMBNAIL_DEFINITIONS).map((pair) => clipText(pair.definition)) }
    }
    case TRUE_FALSE_ACTIVITY: {
      const item = parseHead(row, trueFalseItemSchema)?.[0]
      if (item === undefined) return null
      return { type: TRUE_FALSE_ACTIVITY, statement: clipText(item.statement) }
    }
    case FILL_BLANKS_ACTIVITY: {
      const segments = parseHead(row, z.string())
      if (segments === null || segments.length < MIN_FILL_BLANKS_THUMBNAIL_SEGMENTS || row.questionCount < 1) return null
      return {
        type: FILL_BLANKS_ACTIVITY,
        segments: segments.slice(0, LIBRARY_THUMBNAIL_SEGMENTS).map(clipText),
        blankCount: row.questionCount,
      }
    }
    case GROUP_SORT_ACTIVITY: {
      const groups = parseHead(row, groupSortGroupSchema)
      if (groups === null || groups.length === 0 || row.questionCount < 1) return null
      return {
        type: GROUP_SORT_ACTIVITY,
        groups: groups
          .slice(0, LIBRARY_THUMBNAIL_GROUPS)
          .map((group) => clipThumbnailText(group.name, LIBRARY_THUMBNAIL_OPTION_MAX_LENGTH)),
        itemCount: row.questionCount,
      }
    }
    case ANAGRAM_ACTIVITY: {
      const item = parseHead(row, anagramItemSchema)?.[0]
      if (item === undefined) return null
      const original = [...item.word.normalize('NFC').toUpperCase()].slice(0, LIBRARY_THUMBNAIL_ANAGRAM_LETTERS)
      const sorted = [...original].sort((a, b) => a.localeCompare(b))
      const letters = sorted.every((char, index) => char === original[index]) ? [...sorted].reverse() : sorted
      return {
        type: ANAGRAM_ACTIVITY,
        letters,
        hint: clipText(item.hint),
      }
    }
    case PUZZLE_ACTIVITY: {
      const content = parseHead(row, puzzleContentSchema)?.[0]
      if (content === undefined) return null
      return { type: PUZZLE_ACTIVITY, imageUrl: imageUrl(content.imageId) }
    }
    case FLIP_PAIRS_ACTIVITY: {
      const cards = parseHead(row, flipPairsCardSchema)
      if (cards === null || cards.length === 0 || row.questionCount < 2) return null
      return {
        type: FLIP_PAIRS_ACTIVITY,
        cards: cards.slice(0, LIBRARY_THUMBNAIL_FLIP_PAIRS_CARDS).map((card) => ({
          text: clipThumbnailText(card.text, LIBRARY_THUMBNAIL_OPTION_MAX_LENGTH),
          imageUrl: card.imageId === null ? null : imageUrl(card.imageId),
        })),
        pairCount: row.questionCount,
      }
    }
    case CROSSWORD_ACTIVITY: {
      const firstWord = parseHead(row, crosswordPlacedWordSchema)?.[0]
      if (firstWord === undefined || row.questionCount < 3) return null
      return {
        type: CROSSWORD_ACTIVITY,
        clue: clipText(firstWord.clue),
        wordCount: row.questionCount,
      }
    }
    case WORD_SEARCH_ACTIVITY: {
      const gridRows = parseHead(row, z.array(z.string().min(1).max(4)))
      if (gridRows === null || gridRows.length === 0 || row.questionCount < MIN_WORD_SEARCH_WORDS) return null
      const previewRows = gridRows
        .slice(0, LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE)
        .map((r) => r.slice(0, LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE))
        .filter((r) => r.length > 0)
      if (previewRows.length === 0) return null
      return {
        type: WORD_SEARCH_ACTIVITY,
        previewRows,
        wordCount: row.questionCount,
      }
    }
    case RANK_ORDER_ACTIVITY: {
      const meta = parseHead(
        row,
        z.object({
          prompt: z.string().default(''),
          startLabel: z.string().default(''),
          endLabel: z.string().default(''),
        }),
      )?.[0]
      if (meta === undefined || row.questionCount < MIN_RANK_ORDER_ITEMS) return null
      return {
        type: RANK_ORDER_ACTIVITY,
        prompt: clipText(meta.prompt),
        startLabel: clipThumbnailText(meta.startLabel, LIBRARY_THUMBNAIL_OPTION_MAX_LENGTH),
        endLabel: clipThumbnailText(meta.endLabel, LIBRARY_THUMBNAIL_OPTION_MAX_LENGTH),
        itemCount: row.questionCount,
      }
    }
    case SHORT_ANSWER_ACTIVITY: {
      const question = parseHead(row, shortAnswerQuestionSchema)?.[0]
      if (question === undefined) return null
      return {
        type: SHORT_ANSWER_ACTIVITY,
        text: clipText(question.text),
        imageUrl: question.imageId === null ? null : imageUrl(question.imageId),
      }
    }
    case MISSING_LETTERS_ACTIVITY: {
      if (row.questionCount < 1) return null
      const missingLettersHeadSchema = z.discriminatedUnion('format', [
        z.object({ format: z.literal('words'), item: missingLettersWordItemSchema }),
        z.object({ format: z.literal('text'), text: z.string(), gaps: z.array(missingLettersGapSchema) }),
      ])
      const head = parseHead(row, missingLettersHeadSchema)?.[0]
      if (head === undefined) return null
      if (head.format === 'words') {
        const segments = splitByGaps(head.item.word, head.item.gaps)
          .slice(0, LIBRARY_THUMBNAIL_MISSING_LETTERS_SEGMENTS)
          .map(clipText)
        return {
          type: MISSING_LETTERS_ACTIVITY,
          format: 'words',
          segments,
          hint: clipText(head.item.hint),
          imageUrl: head.item.imageId === null ? null : imageUrl(head.item.imageId),
          gapCount: row.questionCount,
        }
      }
      const segments = splitByGaps(head.text, head.gaps)
        .slice(0, LIBRARY_THUMBNAIL_MISSING_LETTERS_SEGMENTS)
        .map(clipText)
      return {
        type: MISSING_LETTERS_ACTIVITY,
        format: 'text',
        segments,
        hint: '',
        imageUrl: null,
        gapCount: row.questionCount,
      }
    }
    case COMBO_ACTIVITY: {
      const blocks = parseHead(row, comboBlockSchema)
      if (blocks === null || blocks.length === 0 || row.questionCount < 2) return null
      const blockKinds = [...new Set(blocks.map((block) => block.kind))].slice(0, LIBRARY_THUMBNAIL_COMBO_KINDS)
      const first = blocks[0]!
      let firstText: string
      switch (first.kind) {
        case 'quiz':
          firstText = first.question.text
          break
        case 'truefalse':
          firstText = first.item.statement
          break
        case 'shortanswer':
          firstText = first.question.text
          break
        case 'anagram':
          firstText = first.item.hint
          break
        case 'missingletters':
          firstText = first.item.hint || splitByGaps(first.item.word, first.item.gaps).join('_')
          break
        case 'rankorder':
          firstText = first.content.prompt || first.content.startLabel
          break
        default:
          firstText = assertNever(first)
      }
      return {
        type: COMBO_ACTIVITY,
        blockKinds,
        blockCount: row.questionCount,
        previewText: clipText(firstText),
      }
    }
    case QUIZ_ACTIVITY: {
      const question = parseHead(row, quizQuestionSchema)?.[0]
      if (question === undefined) return null
      return {
        type: QUIZ_ACTIVITY,
        text: clipText(question.text),
        imageUrl: question.imageId === null ? null : imageUrl(question.imageId),
        options: question.options
          .slice(0, LIBRARY_THUMBNAIL_OPTIONS)
          .map((option) => ({ text: clipThumbnailText(option.text, LIBRARY_THUMBNAIL_OPTION_MAX_LENGTH) })),
      }
    }
    default:
      return assertNever(row.type)
  }
}
