import type { TrashedQuizSummary } from '@nataskium/shared/schemas'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { quizApi } from '@/entities/quiz'
import { useAuthStore } from '@/features/auth'
import TrashActivities from './TrashActivities.vue'

const FIRST: TrashedQuizSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  type: 'quiz',
  title: 'Первое задание',
  questionCount: 1,
  gradingScale: null,
  shareToken: 'abcdefghijklmnopqrstuv',
  joinCode: '1234',
  introTheme: 'nataskium-night',
  folderId: null,
  thumbnail: null,
  deletedAt: '2026-12-01T10:00:00.000Z',
}

it('подгружает следующую страницу после восстановления последнего видимого задания', async () => {
  useAuthStore().setSession({
    accessToken: 'access-1',
    teacher: { id: 'teacher-1', displayName: 'Анна', email: 'teacher@example.test', hasGoogle: false, hasPassword: true },
  })
  const cursor = { id: FIRST.id, deletedAt: FIRST.deletedAt }
  const second = { ...FIRST, id: '22222222-2222-4222-8222-222222222222', title: 'Второе задание' }
  const listTrash = vi.spyOn(quizApi, 'listTrash')
    .mockResolvedValueOnce({ quizzes: [FIRST], nextCursor: cursor })
    .mockResolvedValueOnce({ quizzes: [second], nextCursor: null })
  const restore = vi.spyOn(quizApi, 'restore').mockResolvedValue(undefined)
  const wrapper = await mountSuspended(TrashActivities)

  try {
    await flushPromises()
    expect(wrapper.get('.trash-activities__name').text()).toBe(FIRST.title)
    await wrapper.get('.trash-activities__btn--restore').trigger('click')
    await flushPromises()

    expect(restore).toHaveBeenCalledWith(FIRST.id, 'access-1')
    expect(listTrash).toHaveBeenLastCalledWith('access-1', cursor)
    expect(wrapper.get('.trash-activities__name').text()).toBe(second.title)
  } finally {
    wrapper.unmount()
    restore.mockRestore()
    listTrash.mockRestore()
  }
})
