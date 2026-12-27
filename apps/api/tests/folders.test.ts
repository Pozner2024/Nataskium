import { randomUUID } from 'node:crypto'
import { MAX_FOLDERS_PER_TEACHER, folderInputSchema, type QuizInput } from '@nataskium/shared/schemas'
import { describe, expect, it } from 'vitest'
import {
  makeCreateFolder,
  makeDeleteFolder,
  makeListFolders,
  makeRenameFolder,
  type FolderRepository,
} from '../src/features/folders'
import { makeMoveQuizToFolder } from '../src/features/quizzes'
import { makeFakeQuizRepository } from './fakes/quizFakes'

type StoredFolder = { id: string; teacherId: string; name: string; quizCount: number }

function makeFakeFolderRepository(): FolderRepository {
  const rows: StoredFolder[] = []
  return {
    async listByTeacher(teacherId) {
      return rows.filter((f) => f.teacherId === teacherId).map(({ id, name, quizCount }) => ({ id, name, quizCount }))
    },
    async countByTeacher(teacherId) {
      return rows.filter((f) => f.teacherId === teacherId).length
    },
    async create(teacherId, name) {
      const folder = { id: randomUUID(), teacherId, name, quizCount: 0 }
      rows.push(folder)
      return { id: folder.id, name: folder.name, quizCount: 0 }
    },
    async renameOwned(id, teacherId, name) {
      const folder = rows.find((f) => f.id === id && f.teacherId === teacherId)
      if (!folder) return null
      folder.name = name
      return { id: folder.id, name: folder.name, quizCount: folder.quizCount }
    },
    async deleteOwned(id, teacherId) {
      const index = rows.findIndex((f) => f.id === id && f.teacherId === teacherId)
      if (index === -1) return false
      rows.splice(index, 1)
      return true
    },
  }
}

const SAMPLE_QUIZ: QuizInput = {
  title: 'Умножение',
  showAnswers: true,
  shuffleQuestions: false,
  gradingScale: null,
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  questions: [
    {
      text: '2 * 3 = ?',
      imageId: null,
      options: [
        { text: '6', isCorrect: true, imageId: null },
        { text: '5', isCorrect: false, imageId: null },
      ],
    },
  ],
}

describe('имя папки', () => {
  it.each([
    ['управляющий символ', '5\u{0007} класс'],
    ['перевод строки', '5\nкласс'],
    ['разворот текста', '5 \u{202E}класс'],
  ])('отклоняет: %s', (_name, name) => {
    expect(folderInputSchema.safeParse({ name }).success).toBe(false)
  })

  it('принимает обычное имя и эмодзи', () => {
    expect(folderInputSchema.parse({ name: ' 5 «А» 👩‍🏫 ' })).toEqual({ name: '5 «А» 👩‍🏫' })
  })
})

describe('папки кабинета учителя', () => {
  it('создаёт, переименовывает и удаляет только свои папки', async () => {
    const folders = makeFakeFolderRepository()
    const listFolders = makeListFolders({ folders })
    const createFolder = makeCreateFolder({ folders })
    const renameFolder = makeRenameFolder({ folders })
    const deleteFolder = makeDeleteFolder({ folders })

    const teacherA = randomUUID()
    const teacherB = randomUUID()

    const created = await createFolder(teacherA, { name: '5 класс' })
    expect(created.name).toBe('5 класс')
    expect(await listFolders(teacherA)).toHaveLength(1)
    expect(await listFolders(teacherB)).toHaveLength(0)

    await expect(renameFolder(teacherB, created.id, { name: 'Чужое' })).rejects.toMatchObject({ status: 404 })
    const renamed = await renameFolder(teacherA, created.id, { name: '6 класс' })
    expect(renamed.name).toBe('6 класс')

    await expect(deleteFolder(teacherB, created.id)).rejects.toMatchObject({ status: 404 })
    await deleteFolder(teacherA, created.id)
    expect(await listFolders(teacherA)).toHaveLength(0)
  })

  it('возвращает 409 при превышении лимита папок', async () => {
    const folders = makeFakeFolderRepository()
    const createFolder = makeCreateFolder({ folders })
    const teacher = randomUUID()

    for (let i = 0; i < MAX_FOLDERS_PER_TEACHER; i++) {
      await createFolder(teacher, { name: `Папка ${i}` })
    }

    await expect(createFolder(teacher, { name: 'Лишняя' })).rejects.toMatchObject({ status: 409 })
  })

  it('переносит задание в папку и обратно, отклоняя чужую папку (404)', async () => {
    const quizzes = makeFakeQuizRepository()
    const teacher = randomUUID()
    const quiz = await quizzes.create(teacher, SAMPLE_QUIZ, 'tok-f', '3001')
    if (quiz === null || quiz === 'referenceMissing') throw new Error('unexpected')

    const ownedFolderId = randomUUID()
    const foreignFolderId = randomUUID()

    const move = makeMoveQuizToFolder({
      quizzes: {
        folderOwnedByTeacher: async (folderId, teacherId) => folderId === ownedFolderId && teacherId === teacher,
        setFolderOwned: quizzes.setFolderOwned,
      },
    })

    await expect(move(teacher, quiz.id, { folderId: foreignFolderId })).rejects.toMatchObject({ status: 404 })

    await move(teacher, quiz.id, { folderId: ownedFolderId })
    expect((await quizzes.listByTeacher(teacher))[0]!.folderId).toBe(ownedFolderId)

    await move(teacher, quiz.id, { folderId: null })
    expect((await quizzes.listByTeacher(teacher))[0]!.folderId).toBeNull()
  })
})
