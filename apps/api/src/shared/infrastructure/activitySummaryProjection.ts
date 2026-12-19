import {
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  LIBRARY_THUMBNAIL_DEFINITIONS,
  LIBRARY_THUMBNAIL_GROUPS,
  LIBRARY_THUMBNAIL_SEGMENTS,
  LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE,
  MISSING_LETTERS_ACTIVITY,
  PUZZLE_ACTIVITY,
  RANK_ORDER_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
} from '@nataskium/shared/schemas'
import { Prisma } from '../../generated/prisma/client'

const headPath = `$[0 to ${LIBRARY_THUMBNAIL_DEFINITIONS - 1}]`
const segmentsPath = `$[0 to ${LIBRARY_THUMBNAIL_SEGMENTS - 1}]`
const groupsPath = `$[0 to ${LIBRARY_THUMBNAIL_GROUPS - 1}]`
const wordSearchRowsPath = `$[0 to ${LIBRARY_THUMBNAIL_WORD_SEARCH_SIZE - 1}]`

export const activitySummaryProjection = Prisma.sql`
  CASE
    WHEN type = ${PUZZLE_ACTIVITY}
      THEN (questions->>'size')::int * (questions->>'size')::int
    WHEN type = ${FILL_BLANKS_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND jsonb_typeof(questions->'blanks') = 'array'
      THEN jsonb_array_length(questions->'blanks')
    WHEN type IN (${CROSSWORD_ACTIVITY}, ${WORD_SEARCH_ACTIVITY})
      AND jsonb_typeof(questions) = 'object'
      AND jsonb_typeof(questions->'words') = 'array'
      THEN jsonb_array_length(questions->'words')
    WHEN type = ${RANK_ORDER_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND jsonb_typeof(questions->'items') = 'array'
      THEN jsonb_array_length(questions->'items')
    WHEN type = ${MISSING_LETTERS_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND questions->>'format' = 'text'
      AND jsonb_typeof(questions->'gaps') = 'array'
      THEN jsonb_array_length(questions->'gaps')
    WHEN type = ${MISSING_LETTERS_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND questions->>'format' = 'words'
      AND jsonb_typeof(questions->'items') = 'array'
      THEN jsonb_array_length(jsonb_path_query_array(questions, '$.items[*].gaps[*]'))
    WHEN type = ${GROUP_SORT_ACTIVITY}
      AND jsonb_typeof(questions) = 'array'
      THEN jsonb_array_length(jsonb_path_query_array(questions, '$[*].items[*]'))
    WHEN type NOT IN (${FILL_BLANKS_ACTIVITY}, ${CROSSWORD_ACTIVITY}, ${WORD_SEARCH_ACTIVITY}, ${RANK_ORDER_ACTIVITY}, ${MISSING_LETTERS_ACTIVITY})
      AND jsonb_typeof(questions) = 'array'
      THEN jsonb_array_length(questions)
  END AS "questionCount",
  CASE
    WHEN type = ${PUZZLE_ACTIVITY}
      THEN jsonb_build_array(questions)
    WHEN type = ${FILL_BLANKS_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND jsonb_typeof(questions->'segments') = 'array'
      THEN jsonb_path_query_array(questions->'segments', ${segmentsPath}::jsonpath)
    WHEN type = ${CROSSWORD_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND jsonb_typeof(questions->'words') = 'array'
      THEN jsonb_path_query_array(questions->'words', '$[0]'::jsonpath)
    WHEN type = ${WORD_SEARCH_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND jsonb_typeof(questions->'grid') = 'array'
      THEN jsonb_path_query_array(questions->'grid', ${wordSearchRowsPath}::jsonpath)
    WHEN type = ${RANK_ORDER_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      THEN jsonb_build_array(
        jsonb_build_object(
          'prompt', COALESCE(questions->'prompt', '""'::jsonb),
          'startLabel', COALESCE(questions->'startLabel', '""'::jsonb),
          'endLabel', COALESCE(questions->'endLabel', '""'::jsonb)
        )
      )
    WHEN type = ${MISSING_LETTERS_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND questions->>'format' = 'words'
      AND jsonb_typeof(questions->'items') = 'array'
      THEN jsonb_build_array(
        jsonb_build_object('format', 'words', 'item', questions->'items'->0)
      )
    WHEN type = ${MISSING_LETTERS_ACTIVITY}
      AND jsonb_typeof(questions) = 'object'
      AND questions->>'format' = 'text'
      THEN jsonb_build_array(
        jsonb_build_object(
          'format', 'text',
          'text', COALESCE(questions->'text', '""'::jsonb),
          'gaps', COALESCE(questions->'gaps', '[]'::jsonb)
        )
      )
    WHEN type = ${GROUP_SORT_ACTIVITY}
      AND jsonb_typeof(questions) = 'array'
      THEN jsonb_path_query_array(questions, ${groupsPath}::jsonpath)
    WHEN type NOT IN (${FILL_BLANKS_ACTIVITY}, ${CROSSWORD_ACTIVITY}, ${WORD_SEARCH_ACTIVITY}, ${RANK_ORDER_ACTIVITY}, ${MISSING_LETTERS_ACTIVITY})
      AND jsonb_typeof(questions) = 'array'
      THEN jsonb_path_query_array(questions, ${headPath}::jsonpath)
  END AS head
`
