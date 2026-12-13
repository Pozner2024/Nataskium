import type { TrashedQuizSummary } from '@nataskium/shared/schemas'
import { toActivityThumbnail } from '../../../shared/application'
import type { QuizRepository } from '../types'

type Deps = {
  quizzes: Pick<QuizRepository, 'listTrashedByTeacher'>
  imageUrl: (imageId: string) => string | null
}

export function makeListTrashedQuizzes(deps: Deps) {
  return async function listTrashedQuizzes(teacherId: string): Promise<TrashedQuizSummary[]> {
    const rows = await deps.quizzes.listTrashedByTeacher(teacherId)
    return rows.map(({ head, ...summary }) => ({
      ...summary,
      thumbnail: toActivityThumbnail({ ...summary, head }, deps.imageUrl),
    }))
  }
}
