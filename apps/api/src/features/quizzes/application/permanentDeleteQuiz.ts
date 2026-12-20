import type { QuizRepository } from '../types'
import { quizNotFound } from './quizErrors'

export type PermanentDeleteImageFiles = {
  listByQuiz(quizId: string, teacherId: string): Promise<string[]>
  removeFiles(imageIds: readonly string[]): Promise<void>
}

type Deps = {
  quizzes: Pick<QuizRepository, 'hardDeleteOwned'>
  imageFiles?: PermanentDeleteImageFiles | null
}

export function makePermanentDeleteQuiz(deps: Deps) {
  return async function permanentDeleteQuiz(teacherId: string, id: string): Promise<void> {
    // Id картинок — до удаления задания: после него строки quiz_images уйдут каскадом.
    // Если hardDeleteOwned вернёт false (активное/чужое задание), файлы не трогаем
    const imageIds = deps.imageFiles ? await deps.imageFiles.listByQuiz(id, teacherId) : []
    if (!(await deps.quizzes.hardDeleteOwned(id, teacherId))) {
      throw quizNotFound()
    }
    if (!deps.imageFiles || imageIds.length === 0) return
    try {
      await deps.imageFiles.removeFiles(imageIds)
    } catch (error) {
      // Удаление задания уже зафиксировано; при сбое S3 файлы дочистит суточная очередь pending_image_deletions.
      // В логе только тип ошибки: в ошибках S3 бывают ключи
      console.error('Quiz image files cleanup failed', error instanceof Error ? error.name : 'unknown')
    }
  }
}
