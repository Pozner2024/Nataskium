import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { makeUpdateProfile } from '../src/features/auth'
import type { TeacherAccount } from '../src/features/auth/types'
import { makeFakeTeachers } from './fakes/authFakes'

describe('updateProfile', () => {
  it('обновляет отображаемое имя учителя и возвращает TeacherView', async () => {
    const teacher: TeacherAccount = {
      id: randomUUID(),
      email: 'teacher@example.test',
      displayName: 'Старое имя',
      passwordHash: 'hash',
      googleId: null,
      emailVerifiedAt: new Date('2026-10-17T10:00:00.000Z'),
      createdAt: new Date('2026-10-17T10:00:00.000Z'),
    }
    const { teachers } = makeFakeTeachers([], [teacher])
    const updateProfile = makeUpdateProfile({ teachers })

    const view = await updateProfile(teacher.id, { displayName: 'Новое имя' })

    expect(view.displayName).toBe('Новое имя')
    expect(view.email).toBe('teacher@example.test')
    expect(view.createdAt).toBe('2026-10-17T10:00:00.000Z')
  })

  it('позволяет очистить имя (null)', async () => {
    const teacher: TeacherAccount = {
      id: randomUUID(),
      email: 'teacher@example.test',
      displayName: 'Имя',
      passwordHash: 'hash',
      googleId: null,
      emailVerifiedAt: new Date(),
    }
    const { teachers } = makeFakeTeachers([], [teacher])
    const updateProfile = makeUpdateProfile({ teachers })

    const view = await updateProfile(teacher.id, { displayName: null })

    expect(view.displayName).toBeNull()
  })

  it('возвращает 401, если учитель не найден', async () => {
    const { teachers } = makeFakeTeachers([], [])
    const updateProfile = makeUpdateProfile({ teachers })

    await expect(updateProfile(randomUUID(), { displayName: 'Имя' })).rejects.toMatchObject({ status: 401 })
  })
})
