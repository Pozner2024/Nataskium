import { expect, test } from '@playwright/test'
import { ACTIVITY_ID, CREATED_AT, SHARE_TOKEN, signInOnReload, waitForHydration } from './helpers/fillBlanks'
import { TEST_IMAGE_URL } from './helpers/site'

const label = 'Не показывать задание в библиотеке'

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === 'phone') await page.setViewportSize({ width: 375, height: 812 })
  await signInOnReload(page)
  await page.route('**/api/library/groups', route => route.fulfill({ json: { groups: [] } }))
})

test('скрытый пазл можно опубликовать и снова скрыть, выбор сохраняется при перезагрузке', async ({ page }) => {
  let hidden = true
  const saved: boolean[] = []
  await page.route(`**/api/puzzles/${ACTIVITY_ID}`, async route => {
    const request = route.request()
    if (request.method() === 'PATCH') {
      expect(request.headers()['if-match']).toBe(`"${ACTIVITY_ID}:${CREATED_AT}"`)
      hidden = request.postDataJSON().hiddenFromLibrary
      saved.push(hidden)
    }
    await route.fulfill({ json: {
      id: ACTIVITY_ID, title: 'Пазл', shareToken: SHARE_TOKEN, joinCode: '1234',
      content: { imageId: ACTIVITY_ID, size: 2 },
      imageUrl: TEST_IMAGE_URL,
      createdAt: CREATED_AT, updatedAt: CREATED_AT, ...(hidden ? { hiddenFromLibrary: true } : {}),
    } })
  })
  await page.goto(`/teacher/puzzle/${ACTIVITY_ID}`)
  await waitForHydration(page)
  const checkbox = page.getByRole('checkbox', { name: label })
  await expect(checkbox).toBeChecked()
  for (const checked of [false, true]) {
    await checkbox.setChecked(checked)
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect(page.locator('.puzzle-editor__notice--saved')).toBeVisible()
    await page.reload()
    await waitForHydration(page)
    await expect(checkbox).toBeChecked({ checked })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  expect(saved).toEqual([false, true])
})

test('отключение шпаргалок не скрывает галочку в ручном редакторе и форме AI', async ({ page }) => {
  await page.goto('/teacher/create')
  await waitForHydration(page)
  await page.getByRole('checkbox', { name: 'Показывать шпаргалки' }).uncheck()
  for (const path of ['/teacher/quiz/new', '/teacher/ai']) {
    await page.goto(path)
    await waitForHydration(page)
    await expect(page.locator('.editor-cheat-sheet')).toHaveCount(0)
    const checkbox = page.getByRole('checkbox', { name: label })
    await expect(checkbox).toBeVisible()
    await expect(checkbox).not.toBeChecked()
    await checkbox.check()
    await expect(checkbox).toBeChecked()
    await checkbox.uncheck()
  }
})
