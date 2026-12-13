import type { MoveQuizToFolderInput } from '@nataskium/shared/schemas'
import type { QuizRepository } from '../types'
import { quizNotFound } from './quizErrors'

type Deps = {
  quizzes: Pick<QuizRepository, 'folderOwnedByTeacher' | 'setFolderOwned'>
}

export function makeMoveQuizToFolder(deps: Deps) {
  return async function moveQuizToFolder(teacherId: string, id: string, input: MoveQuizToFolderInput): Promise<void> {
    if (input.folderId !== null && !(await deps.quizzes.folderOwnedByTeacher(input.folderId, teacherId))) {
      throw quizNotFound()
    }
    if (!(await deps.quizzes.setFolderOwned(id, teacherId, input.folderId))) {
      throw quizNotFound()
    }
  }
}
