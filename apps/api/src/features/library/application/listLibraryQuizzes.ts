import { LIBRARY_MAX_PAGE, LIBRARY_PAGE_SIZE, formatLibraryCursor, readLibraryCursor, type LibraryListQuery, type LibraryListResponse } from '@nataskium/shared/schemas'
import { toActivityThumbnail } from '../../../shared/application'
import { ValidationError } from '../../../shared/errors'
import type { LibraryImageUrl, LibraryRepository } from '../types'
import { libraryNotFound } from './libraryErrors'
import { toLibrarySummary } from './toLibrarySummary'

export function makeListLibraryQuizzes(deps: { library: LibraryRepository; imageUrl: LibraryImageUrl }) {
  return async function listLibraryQuizzes(query: LibraryListQuery): Promise<LibraryListResponse> {
    if (query.group !== undefined && !(await deps.library.groupExists(query.group))) throw libraryNotFound()
    const after = query.cursor === undefined ? undefined : readLibraryCursor(query.cursor)
    if (after === null) throw new ValidationError([{ path: ['cursor'], message: 'Invalid library cursor' }])

    // На одну строку больше страницы: по ней видно, есть ли следующая, без отдельного count
    const rows = await deps.library.list({
      group: query.group,
      q: query.q,
      type: query.type,
      offset: after === undefined ? (query.page - 1) * LIBRARY_PAGE_SIZE : 0,
      limit: LIBRARY_PAGE_SIZE + 1,
      after,
    })
    const visible = rows.slice(0, LIBRARY_PAGE_SIZE)
    const hasMore = rows.length > LIBRARY_PAGE_SIZE
    const last = visible.at(-1)
    return {
      quizzes: visible.map((row) => ({
        ...toLibrarySummary(row, row.questionCount),
        introTheme: row.introTheme,
        thumbnail: toActivityThumbnail(row, deps.imageUrl),
      })),
      page: query.page,
      hasNext: hasMore && (after !== undefined || query.page < LIBRARY_MAX_PAGE),
      nextCursor: hasMore && last ? formatLibraryCursor({ createdAt: last.cursorCreatedAt, number: last.number }) : null,
    }
  }
}
