import type { QuizRepository } from '../types'
import { quizNotFound } from './quizErrors'

type Deps = {
  quizzes: Pick<QuizRepository, 'hardDeleteOwned'>
}

export function makePermanentDeleteQuiz(deps: Deps) {
  return async function permanentDeleteQuiz(teacherId: string, id: string): Promise<void> {
    if (!(await deps.quizzes.hardDeleteOwned(id, teacherId))) {
      throw quizNotFound()
    }
  }
}
