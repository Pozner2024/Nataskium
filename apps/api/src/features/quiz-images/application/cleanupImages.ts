import { QUIZ_IMAGE_KEY_PREFIX, quizImageKey } from './imageKey'
import type { QuizImageRepository, QuizImageStorage } from '../types'

// Картинку загрузили, но викторину не сохранили — через сутки строка и файл удаляются.
// Тот же срок защищает сверку: загрузка пишет файл раньше строки, свежий файл без строки — не сирота
export const ORPHAN_IMAGE_TTL_MS = 24 * 60 * 60 * 1000
// Не раздувать IN-список одного запроса к базе
const ID_BATCH_SIZE = 1000
// Остаток ключа после QUIZ_IMAGE_KEY_PREFIX — ровно как строит quizImageKey (randomUUID, нижний регистр)
const IMAGE_FILE_NAME_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/

export type CleanupImagesDeps = {
  images: QuizImageRepository
  deletions?: {
    pending(limit: number, afterId?: string): Promise<string[]>
    acknowledge(ids: string[]): Promise<void>
  }
  // null — хранилище не настроено: файлов нет, чистятся только строки
  storage: QuizImageStorage | null
  // Сверка удаляет файлы без строки в базе — только если бакет принадлежит ТОЛЬКО этой базе (IMAGE_STORAGE_RECONCILE)
  reconcileStorage: boolean | 'preview'
  now: () => Date
}

function batches<T>(items: readonly T[]): T[][] {
  const result: T[][] = []
  for (let start = 0; start < items.length; start += ID_BATCH_SIZE) result.push(items.slice(start, start + ID_BATCH_SIZE))
  return result
}

// Только тип: в ошибках Prisma и S3 бывают id и ключи
function logFailure(step: string, error: unknown): void {
  console.error(`[image-cleanup] ${step} failed`, { errorType: error instanceof Error ? error.name : typeof error })
}

// Ключи не по шаблону (чужие объекты бакета) — null, сверка их не трогает
function imageIdFromKey(key: string): string | null {
  if (!key.startsWith(QUIZ_IMAGE_KEY_PREFIX)) return null
  return IMAGE_FILE_NAME_PATTERN.exec(key.slice(QUIZ_IMAGE_KEY_PREFIX.length))?.[1] ?? null
}

// Привязка могла измениться после выборки, поэтому удаляем только через атомарный deleteDetached.
// Проходим по id без смещения: уже обработанные строки могут исчезнуть из следующей выборки.
async function removeOrphans(deps: CleanupImagesDeps, olderThan: Date): Promise<void> {
  let afterId: string | undefined
  let removed = 0
  for (;;) {
    const ids = await deps.images.listOrphans(olderThan, ID_BATCH_SIZE, afterId)
    if (!ids.length) break
    const deleted = await deps.images.deleteDetached(ids)
    removed += deleted.length
    if (deps.storage && deleted.length) await removeBatch(deps.storage, deps.deletions, deleted)
    if (ids.length < ID_BATCH_SIZE) break
    afterId = ids.at(-1)
  }
  if (removed) console.log('[image-cleanup] orphan images removed', { rows: removed })
}

async function missingIds(images: QuizImageRepository, ids: string[]): Promise<string[]> {
  const existing = new Set(await images.existingIds(ids))
  return ids.filter((id) => !existing.has(id))
}

async function removeBatch(
  storage: QuizImageStorage,
  deletions: CleanupImagesDeps['deletions'],
  ids: string[],
  missing = ids,
): Promise<void> {
  const keys = missing.map(quizImageKey)
  try {
    const failed = new Set<string>()
    if (keys.length && storage.removeWithFailures) {
      for (const key of await storage.removeWithFailures(keys)) failed.add(key)
    } else if (keys.length) {
      await storage.remove(keys)
    }
    if (failed.size) console.error('[image-cleanup] pending deletions deferred', { count: failed.size })
    const confirmed = ids.filter((id) => !failed.has(quizImageKey(id)))
    if (confirmed.length) await deletions?.acknowledge(confirmed)
  } catch (error) {
    logFailure('deletion batch', error)
  }
}

// Только подтверждённые удаления. Они безопасны даже после удаления последнего учителя.
async function drainDeletions({ images, deletions, storage }: CleanupImagesDeps): Promise<void> {
  if (!deletions || !storage) return
  let afterId: string | undefined
  for (;;) {
    const ids = await deletions.pending(ID_BATCH_SIZE, afterId)
    if (!ids.length) return
    // Снимок мог вернуть привязку файла, который ранее попал в очередь.
    const missing = await missingIds(images, ids)
    await removeBatch(storage, deletions, ids, missing)
    if (ids.length < ID_BATCH_SIZE) return
    afterId = ids.at(-1)
  }
}

// До конца обхода ничего не удаляем. Массовое расхождение требует проверки снимка БД и бакета.
const MAX_STRAY_FILES = 100
async function reconcileFiles(deps: CleanupImagesDeps, storage: QuizImageStorage, olderThan: Date): Promise<void> {
  const strayIds: string[] = []
  let candidates = 0
  let withoutDate = 0
  const inspectPage = async (objects: Awaited<ReturnType<QuizImageStorage['listObjects']>>) => {
    const ids: string[] = []
    for (const object of objects) {
      if (object.lastModified === null || !Number.isFinite(object.lastModified.getTime())) {
        withoutDate++
        continue
      }
      if (object.lastModified >= olderThan) continue
      const id = imageIdFromKey(object.key)
      if (id !== null) ids.push(id)
    }
    for (const batch of batches(ids)) {
      const missing = await missingIds(deps.images, batch)
      candidates += missing.length
      if (deps.reconcileStorage === 'preview') continue
      if (candidates > MAX_STRAY_FILES) throw new Error('Storage reconciliation limit exceeded')
      strayIds.push(...missing)
    }
  }
  const remaining = await storage.listObjects(QUIZ_IMAGE_KEY_PREFIX, inspectPage)
  if (remaining.length) await inspectPage(remaining)
  if (withoutDate > 0) console.log('[image-cleanup] objects without modification date skipped', { withoutDate })
  if (deps.reconcileStorage === 'preview') {
    const emptyDatabase = (await deps.images.countAll()) === 0
    console.log('[image-cleanup] reconciliation preview', { candidates, emptyDatabase, exceedsLimit: candidates > MAX_STRAY_FILES })
    return
  }
  if (!strayIds.length) return
  if ((await deps.images.countAll()) === 0) {
    console.error('[image-cleanup] stray files kept: quiz_images is empty', { candidates })
    return
  }
  // Между первой страницей и концом обхода строка могла появиться снова.
  const confirmed = await missingIds(deps.images, strayIds)
  if (!confirmed.length) return
  await storage.remove(confirmed.map(quizImageKey))
  console.log('[image-cleanup] stray files removed', { files: confirmed.length })
}

// Сбой одного шага не мешает другому и не роняет процесс — следующий запуск повторит
export function makeCleanupImages(deps: CleanupImagesDeps) {
  return async function cleanupImages(): Promise<void> {
    const olderThan = new Date(deps.now().getTime() - ORPHAN_IMAGE_TTL_MS)
    if (deps.reconcileStorage !== 'preview') {
      try {
        await drainDeletions(deps)
      } catch (error) {
        logFailure('pending deletions', error)
      }
      try {
        await removeOrphans(deps, olderThan)
      } catch (error) {
        logFailure('orphan images', error)
      }
    }

    const { storage } = deps
    if (storage === null || !deps.reconcileStorage) return
    try {
      await reconcileFiles(deps, storage, olderThan)
    } catch (error) {
      logFailure('stray files', error)
    }
  }
}
