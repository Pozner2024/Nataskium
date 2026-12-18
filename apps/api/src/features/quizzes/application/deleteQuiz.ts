import type { QuizWriteDeps } from '../types'
import { quizNotFound } from './quizErrors'

export function makeDeleteQuiz(deps: Omit<QuizWriteDeps, 'quizzes'>) {
  return async function deleteQuiz(teacherId: string, id: string): Promise<void> {
    await deps.transaction(async ({ quizzes }) => {
      if (!(await quizzes.softDeleteOwned(id, teacherId))) throw quizNotFound()
    })
  }
}
