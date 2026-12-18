import { TRASH_PAGE_SIZE, type TrashCursor, type TrashedQuizListResponse } from '@nataskium/shared/schemas'
import { toActivityThumbnail } from '../../../shared/application'
import type { QuizRepository } from '../types'

type Deps = {
  quizzes: Pick<QuizRepository, 'listTrashedByTeacher'>
  imageUrl: (imageId: string) => string | null
}

export function makeListTrashedQuizzes(deps: Deps) {
  return async function listTrashedQuizzes(teacherId: string, cursor?: TrashCursor): Promise<TrashedQuizListResponse> {
    const rows = await deps.quizzes.listTrashedByTeacher(teacherId, cursor)
    const quizzes = rows.slice(0, TRASH_PAGE_SIZE).map(({ head, ...summary }) => ({
      ...summary,
      thumbnail: toActivityThumbnail({ ...summary, head }, deps.imageUrl),
    }))
    const last = quizzes.at(-1)
    const nextCursor = rows.length > TRASH_PAGE_SIZE && last ? { deletedAt: last.deletedAt, id: last.id } : null
    return { quizzes, nextCursor }
  }
}
