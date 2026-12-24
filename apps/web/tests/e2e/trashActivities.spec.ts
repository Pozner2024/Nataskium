import { expect, test } from '@playwright/test'
import { TEST_IMAGE_URL } from './helpers/site'
import {
  ACTIVITY_ID,
  COPY_ID,
  SHARE_TOKEN,
  signInOnReload,
  startIntro,
  waitForHydration,
} from './helpers/fillBlanks'

const DELETED_AT = '2026-12-19T10:00:00.000Z'

test.describe('Корзина и восстановление заданий с картинками', () => {
  test('восстанавливает задание с картинкой, открывает /play/:token с изображением и удаляет второе задание навсегда', async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
    await signInOnReload(page)

    let trashed = [
      {
        id: ACTIVITY_ID,
        type: 'quiz',
        title: 'Викторина с картинкой',
        questionCount: 1,
        gradingScale: 'five',
        shareToken: SHARE_TOKEN,
        joinCode: '4321',
        introTheme: 'nataskium-night',
        folderId: null,
        deletedAt: DELETED_AT,
        thumbnail: {
          type: 'quiz',
          text: 'Кто изображён?',
          imageUrl: TEST_IMAGE_URL,
          options: [{ text: 'Нат' }, { text: 'Кот' }],
        },
      },
      {
        id: COPY_ID,
        type: 'puzzle',
        title: 'Пазл в корзине',
        questionCount: 4,
        gradingScale: null,
        shareToken: 'FFFFFFFFFFFFFFFFFFFFFF',
        joinCode: '8765',
        introTheme: 'nataskium-day',
        folderId: null,
        deletedAt: DELETED_AT,
        thumbnail: { type: 'puzzle', imageUrl: TEST_IMAGE_URL },
      },
    ]

    let restored = false
    const restoredIds: string[] = []
    const permanentDeletedIds: string[] = []

    await page.route((url) => url.pathname === '/api/quizzes/trash', (route) =>
      route.fulfill({ json: { quizzes: trashed, nextCursor: null } }),
    )
    await page.route((url) => /^\/api\/quizzes\/[^/]+\/restore$/.test(url.pathname), (route) => {
      const id = route.request().url().split('/api/quizzes/')[1]!.split('/restore')[0]!
      restoredIds.push(id)
      restored = true
      trashed = trashed.filter((item) => item.id !== id)
      return route.fulfill({ status: 204, body: '' })
    })
    await page.route((url) => /^\/api\/quizzes\/[^/]+\/permanent$/.test(url.pathname), (route) => {
      const id = route.request().url().split('/api/quizzes/')[1]!.split('/permanent')[0]!
      permanentDeletedIds.push(id)
      trashed = trashed.filter((item) => item.id !== id)
      return route.fulfill({ status: 204, body: '' })
    })
    await page.route((url) => url.pathname === `/api/play/${SHARE_TOKEN}`, (route) => {
      if (!restored) return route.fulfill({ status: 404, json: { error: 'Not found' } })
      return route.fulfill({
        json: {
          type: 'quiz',
          quiz: {
            title: 'Викторина с картинкой',
            showAnswers: false,
            timer: { mode: 'none' },
            version: 'v1',
            introTheme: 'nataskium-night',
            questions: [
              {
                text: 'Кто изображён?',
                imageUrl: TEST_IMAGE_URL,
                selectCount: 1,
                options: [
                  { text: 'Нат', imageUrl: null },
                  { text: 'Кот', imageUrl: null },
                ],
              },
            ],
          },
        },
      })
    })

    await page.goto('/teacher/trash')
    await waitForHydration(page)

    const cards = page.locator('.trash-activities__card')
    await expect(cards).toHaveCount(2)
    await expect(cards.first().locator('img').first()).toHaveAttribute('src', TEST_IMAGE_URL)

    // Восстанавливаем викторину с картинкой
    await cards.first().locator('.trash-activities__btn--restore').click()
    await expect(cards).toHaveCount(1)
    expect(restoredIds).toEqual([ACTIVITY_ID])

    // Восстановленная викторина открывается по ссылке с сохранённой картинкой
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(`/play/${SHARE_TOKEN}`)
    await waitForHydration(page)
    await startIntro(page)
    await expect(page.locator('.play-question__image-img')).toHaveAttribute('src', TEST_IMAGE_URL)

    // Возвращаемся в корзину и удаляем пазл навсегда через подтверждение
    await page.goto('/teacher/trash')
    await waitForHydration(page)
    await expect(cards).toHaveCount(1)

    await cards.first().locator('.trash-activities__btn--delete').click()
    const dialog = page.locator('dialog[open]')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Удалить навсегда' }).click()

    await expect.poll(() => permanentDeletedIds).toEqual([COPY_ID])
    await expect(page.locator('.trash-activities__card')).toHaveCount(0)
  })
})
