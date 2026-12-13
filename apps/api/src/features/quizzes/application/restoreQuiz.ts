import { MAX_QUIZZES_PER_TEACHER } from '@nataskium/shared/schemas'
import type { QuizRepository } from '../types'
import { quizLimitReached, quizNotFound } from './quizErrors'

type Deps = {
  quizzes: Pick<QuizRepository, 'countByTeacher' | 'restoreOwned'>
}

export function makeRestoreQuiz(deps: Deps) {
  return async function restoreQuiz(teacherId: string, id: string): Promise<void> {
    if ((await deps.quizzes.countByTeacher(teacherId)) >= MAX_QUIZZES_PER_TEACHER) {
      throw quizLimitReached()
    }
    if (!(await deps.quizzes.restoreOwned(id, teacherId))) {
      throw quizNotFound()
    }
  }
}
