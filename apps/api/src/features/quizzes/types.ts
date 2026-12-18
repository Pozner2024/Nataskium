import type { QuizInput, QuizSummary, TrashCursor, TrashedQuizSummary } from '@nataskium/shared/schemas'
import type { RawActivityRow, ThumbnailSource } from '../../shared/application'

export type StoredQuiz = QuizInput & { id: string; shareToken: string; joinCode: string; updatedAt: Date }

// Строка списка: превью ещё не собрано, вместо него первые элементы содержимого (head)
export type QuizListRow = Omit<QuizSummary, 'thumbnail'> & ThumbnailSource
export type TrashedQuizListRow = Omit<TrashedQuizSummary, 'thumbnail'> & ThumbnailSource

// Каждый метод с teacherId сам проверяет владельца и deletedAt: чужая и удалённая викторины неотличимы от отсутствующей
export type QuizRepository = {
  // Без вопросов: список показывает только их количество, его считает база
  listByTeacher(teacherId: string): Promise<QuizListRow[]>
  // Удалённые задания всех типов, в корзине (deletedAt IS NOT NULL)
  listTrashedByTeacher(teacherId: string, cursor?: TrashCursor): Promise<TrashedQuizListRow[]>
  // Только неудалённые
  countByTeacher(teacherId: string): Promise<number>
  findOwned(id: string, teacherId: string): Promise<StoredQuiz | null>
  findOwnedAny?(id: string, teacherId: string): Promise<RawActivityRow | null>
  // null — shareToken или joinCode уже занят (повторные попытки делаются в use-case);
  // 'referenceMissing' — нет учителя или группы (внешний ключ): транзакция прервана, причину выясняет use-case.
  // isPublic по умолчанию true: задание автоматически публикуется в библиотеку; копия из библиотеки — false
  create(
    teacherId: string,
    input: QuizInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredQuiz | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: QuizInput, expectedRevision?: Date): Promise<StoredQuiz | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  // Восстановление, окончательное удаление и перенос в папку работают по всем типам заданий учителя
  restoreOwned(id: string, teacherId: string): Promise<boolean>
  hardDeleteOwned(id: string, teacherId: string): Promise<boolean>
  folderOwnedByTeacher(folderId: string, teacherId: string): Promise<boolean>
  setFolderOwned(id: string, teacherId: string, folderId: string | null): Promise<boolean>
  // Физически удаляет викторины всех учителей, мягко удалённые раньше olderThan; возвращает их число
  purgeDeletedBefore(olderThan: Date): Promise<number>
  groupExists(slug: string): Promise<boolean>
  // Для ученика: без владельца, но удалённая не находится
  findByShareToken(token: string): Promise<StoredQuiz | null>
  // Резолв короткого кода по всем типам заданий (удалённые не находятся)
  findShareTokenByJoinCode(joinCode: string): Promise<string | null>
}

// Картинки викторины внутри транзакции сохранения. Реализация — репозиторий quiz-images, связывание в app.ts
export type QuizImageLinks = {
  // Привязывает только картинки учителя, свободные или уже этой викторины; возвращает число привязанных
  attach(quizId: string, teacherId: string, ids: readonly string[]): Promise<number>
  // Отвязывает картинки викторины, которых нет в keepIds; возвращает id отвязанных
  detachMissing(quizId: string, teacherId: string, keepIds: readonly string[]): Promise<string[]>
}

export type QuizTransactionRepositories = { quizzes: QuizRepository; images: QuizImageLinks }

// Всё, что сделано в work, фиксируется вместе; исключение из work откатывает всё
export type QuizTransaction = <T>(work: (repositories: QuizTransactionRepositories) => Promise<T>) => Promise<T>

// Файлы картинок в хранилище; в use-case — null, если хранилище не настроено
export type QuizImageFiles = {
  publicUrl(imageId: string): string
  removeFiles(imageIds: readonly string[]): Promise<void>
  // Удаляет строки из imageIds, не привязанные ни к одной викторине; возвращает id удалённых
  deleteDetached(imageIds: readonly string[]): Promise<string[]>
}

export type QuizWriteDeps = {
  quizzes: QuizRepository
  transaction: QuizTransaction
  imageFiles: QuizImageFiles | null
}
