import { randomUUID } from 'node:crypto'
import { MAX_QUIZZES_PER_TEACHER, type QuizInput } from '@nataskium/shared/schemas'
import { describe, expect, it, vi } from 'vitest'
import {
  makeListTrashedQuizzes,
  makePermanentDeleteQuiz,
  makeRestoreQuiz,
} from '../src/features/quizzes'
import { makeFakeQuizRepository } from './fakes/quizFakes'

const SAMPLE_QUIZ: QuizInput = {
  title: 'Дроби',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: null,
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  questions: [
    {
      text: '1/2 + 1/2 = ?',
      imageId: null,
      options: [
        { text: '1', isCorrect: true, imageId: null },
        { text: '2', isCorrect: false, imageId: null },
      ],
    },
  ],
}

describe('корзина заданий (trash / restore / permanent delete)', () => {
  it('показывает только удалённые задания текущего учителя и восстанавливает их', async () => {
    const quizzes = makeFakeQuizRepository()
    const teacherA = randomUUID()
    const teacherB = randomUUID()

    const quizA = await quizzes.create(teacherA, SAMPLE_QUIZ, 'tok-a', '1001')
    const quizB = await quizzes.create(teacherB, SAMPLE_QUIZ, 'tok-b', '1002')
    if (quizA === null || quizA === 'referenceMissing' || quizB === null || quizB === 'referenceMissing') {
      throw new Error('unexpected create failure')
    }

    await quizzes.softDeleteOwned(quizA.id, teacherA)
    await quizzes.softDeleteOwned(quizB.id, teacherB)

    const listTrashed = makeListTrashedQuizzes({ quizzes, imageUrl: () => null })
    const restore = makeRestoreQuiz({ quizzes })

    const { quizzes: trashedA } = await listTrashed(teacherA)
    expect(trashedA).toHaveLength(1)
    expect(trashedA[0]!.id).toBe(quizA.id)

    await expect(restore(teacherA, quizB.id)).rejects.toMatchObject({ status: 404 })

    await restore(teacherA, quizA.id)
    await expect(listTrashed(teacherA)).resolves.toEqual({ quizzes: [], nextCursor: null })
    expect(await quizzes.listByTeacher(teacherA)).toHaveLength(1)
  })

  it('возвращает 409 при восстановлении, если достигнут лимит активных заданий', async () => {
    const quizzes = makeFakeQuizRepository()
    const teacher = randomUUID()

    const trashed = await quizzes.create(teacher, SAMPLE_QUIZ, 'tok-trashed', '9000')
    if (trashed === null || trashed === 'referenceMissing') throw new Error('unexpected')
    await quizzes.softDeleteOwned(trashed.id, teacher)

    for (let i = 0; i < MAX_QUIZZES_PER_TEACHER; i++) {
      await quizzes.create(teacher, SAMPLE_QUIZ, `tok-${i}`, String(1000 + i))
    }

    const restore = makeRestoreQuiz({ quizzes })
    await expect(restore(teacher, trashed.id)).rejects.toMatchObject({ status: 409 })
  })

  it('окончательно удаляет только своё задание из корзины', async () => {
    const quizzes = makeFakeQuizRepository()
    const teacherA = randomUUID()
    const teacherB = randomUUID()

    const active = await quizzes.create(teacherA, SAMPLE_QUIZ, 'tok-active', '2001')
    const deleted = await quizzes.create(teacherA, SAMPLE_QUIZ, 'tok-del', '2002')
    if (active === null || active === 'referenceMissing' || deleted === null || deleted === 'referenceMissing') {
      throw new Error('unexpected')
    }
    await quizzes.softDeleteOwned(deleted.id, teacherA)

    const permanentDelete = makePermanentDeleteQuiz({ quizzes })
    await expect(permanentDelete(teacherA, active.id)).rejects.toMatchObject({ status: 404 })
    await expect(permanentDelete(teacherB, deleted.id)).rejects.toMatchObject({ status: 404 })

    await permanentDelete(teacherA, deleted.id)
    expect(await quizzes.listTrashedByTeacher(teacherA)).toHaveLength(0)
    await expect(permanentDelete(teacherA, deleted.id)).rejects.toMatchObject({ status: 404 })
  })

  it('сразу удаляет файлы картинок из S3 после hardDeleteOwned и не трогает их при 404 или сбое S3', async () => {
    const quizzes = makeFakeQuizRepository()
    const teacherA = randomUUID()
    const teacherB = randomUUID()

    const active = await quizzes.create(teacherA, SAMPLE_QUIZ, 'tok-img-active', '3001')
    const trashed = await quizzes.create(teacherA, SAMPLE_QUIZ, 'tok-img-trash', '3002')
    const trashedFail = await quizzes.create(teacherA, SAMPLE_QUIZ, 'tok-img-fail', '3003')
    if (
      active === null || active === 'referenceMissing' ||
      trashed === null || trashed === 'referenceMissing' ||
      trashedFail === null || trashedFail === 'referenceMissing'
    ) {
      throw new Error('unexpected create failure')
    }
    await quizzes.softDeleteOwned(trashed.id, teacherA)
    await quizzes.softDeleteOwned(trashedFail.id, teacherA)

    const img1 = randomUUID()
    const img2 = randomUUID()
    const listByQuiz = vi.fn(async (quizId: string) => {
      if (quizId === trashed.id) return [img1, img2]
      if (quizId === trashedFail.id) return [img1]
      return [img1]
    })
    const removeFiles = vi.fn(async () => {})
    const permanentDelete = makePermanentDeleteQuiz({ quizzes, imageFiles: { listByQuiz, removeFiles } })

    // Активное или чужое задание -> 404, файлы не удаляются
    await expect(permanentDelete(teacherA, active.id)).rejects.toMatchObject({ status: 404 })
    await expect(permanentDelete(teacherB, trashed.id)).rejects.toMatchObject({ status: 404 })
    expect(removeFiles).not.toHaveBeenCalled()

    // Удаление своего задания из корзины -> сразу удаляет файлы из S3
    await permanentDelete(teacherA, trashed.id)
    expect(listByQuiz).toHaveBeenCalledWith(trashed.id, teacherA)
    expect(removeFiles).toHaveBeenCalledTimes(1)
    expect(removeFiles).toHaveBeenCalledWith([img1, img2])

    // Сбой S3 не роняет ответ (best-effort; остаток заберёт очередь pending_image_deletions)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    removeFiles.mockRejectedValueOnce(new Error('S3 unavailable'))
    await expect(permanentDelete(teacherA, trashedFail.id)).resolves.toBeUndefined()
    expect(errorSpy).toHaveBeenCalledWith('Quiz image files cleanup failed', 'Error')
    errorSpy.mockRestore()
  })
})
