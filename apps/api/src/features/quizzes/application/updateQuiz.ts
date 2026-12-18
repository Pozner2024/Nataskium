import { requireActivityUpdate } from '../../../shared/application/requireActivityUpdate'
import type { QuizInput } from '@nataskium/shared/schemas'
import type { QuizWriteDeps, StoredQuiz } from '../types'
import { collectImageIds, discardImages, syncQuizImages } from './quizImages'
import { quizNotFound, unknownGroup } from './quizErrors'

export function makeUpdateQuiz(deps: QuizWriteDeps) {
  return async function updateQuiz(teacherId: string, id: string, input: QuizInput, expectedRevision?: Date): Promise<StoredQuiz> {
    const imageIds = collectImageIds(input, deps.imageFiles)
    if (!(await deps.quizzes.groupExists(input.group))) throw unknownGroup()
    const { updated, detached } = await deps.transaction(async ({ quizzes, images }) => {
      const updated = await requireActivityUpdate(
        await quizzes.updateOwned(id, teacherId, input, expectedRevision),
        expectedRevision,
        () => quizzes.findOwned(id, teacherId),
        quizNotFound,
      )
      return { updated, detached: await syncQuizImages(images, id, teacherId, imageIds) }
    })
    await discardImages(deps.imageFiles, detached)
    return updated
  }
}
