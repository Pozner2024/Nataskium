import { UNKNOWN_IMAGE_REASON } from '@nataskium/shared/schemas'
import { AppError } from '../errors'

const BAD_REQUEST_STATUS = 400
const SERVICE_UNAVAILABLE_STATUS = 503

export type ActivityImageLinks = {
  // Привязывает только свои картинки: ничьи или уже этого задания. Возвращает число привязанных
  attach(quizId: string, teacherId: string, ids: string[]): Promise<number>
  detachMissing(quizId: string, teacherId: string, keepIds: string[]): Promise<string[]>
}

export type ActivityImageFiles = {
  deleteDetached(ids: string[]): Promise<string[]>
  removeFiles(ids: string[]): Promise<void>
}

export const imageStorageUnavailable = (): AppError => new AppError(SERVICE_UNAVAILABLE_STATUS, 'Image storage is unavailable')

// Одна картинка в двух местах запрещена: удаление из одного места удалило бы файл у другого
export function requireUsableImages(ids: string[], files: ActivityImageFiles | null): void {
  if (ids.length > 0 && files === null) throw imageStorageUnavailable()
  if (new Set(ids).size !== ids.length) throw new AppError(BAD_REQUEST_STATUS, 'Image is used more than once')
}

// Вызывать в транзакции после проверки владельца задания: исключение откатывает сохранение.
// Возвращает id отвязанных картинок — их файлы удаляются только после коммита
export async function syncActivityImages(
  images: ActivityImageLinks,
  quizId: string,
  teacherId: string,
  ids: string[],
): Promise<string[]> {
  if ((await images.attach(quizId, teacherId, ids)) !== ids.length) throw new AppError(BAD_REQUEST_STATUS, UNKNOWN_IMAGE_REASON)
  return images.detachMissing(quizId, teacherId, ids)
}

// После коммита. Файлы — только удалённых строк: другая вкладка могла успеть привязать картинку снова.
// Сбой не валит ответ: оставшееся добьёт очистка «осиротевших» картинок
export async function discardActivityImages(files: ActivityImageFiles | null, ids: string[], label: string): Promise<void> {
  if (files === null || ids.length === 0) return
  try {
    const deleted = await files.deleteDetached(ids)
    await files.removeFiles(deleted)
  } catch (error) {
    console.error(`${label} image cleanup failed`, error instanceof Error ? error.name : 'unknown')
  }
}
