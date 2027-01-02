import { expect, test, type Page } from '@playwright/test'
import {
  ACTIVITY_ID,
  CHORES_STORY,
  SHARE_TOKEN,
  SIMPLE_THREE,
  VERSION_V1,
  VERSION_V2,
  assertZeroHorizontalOverflow,
  blankSlot,
  blankSlots,
  buildTeacherPayload,
  computeFillBlanksResult,
  dragByPointer,
  mockPlayApi,
  mockTeacherApi,
  progressCounter,
  readComputedTokens,
  readCopiedText,
  setEditorContent,
  signInOnReload,
  spyClipboard,
  startIntro,
  tapPlaceWord,
  toTimerSeconds,
  visibleCheckButton,
  waitForHydration,
  wordBankList,
  wordChip,
} from './helpers/fillBlanks'

const INTRO_ANIMATION_TIMEOUT_MS = 15_000
const LIMIT_SECONDS = 60
const MIN_SECONDS_AFTER_LANDING = 58
const LONG_PRESS_DELAY_MS = 350
// Полоса со словами на телефоне ниже на 58px (без «Проверить»): на столько же короче прокрутка, иначе первый пропуск уходит под неё
const STICKY_TRAY_SCROLL_PX = 242
const STICKY_TRAY_LONG_STORY_SCROLL_PX = 192
const ALL_PLACED_RE = /^(Все пропуски заполнены|All blanks are filled|Alle Lücken sind ausgefüllt|Tous les trous sont remplis)/i

// Пока расставлено не всё: на телефоне «Проверить» не показана, на широком экране видна и неактивна
async function expectCheckUnavailable(page: Page, isMobile: boolean) {
  if (isMobile) await expect(visibleCheckButton(page)).toHaveCount(0)
  else await expect(visibleCheckButton(page)).toBeDisabled()
}

test.describe('F2–F6 функциональные тесты игры: Tier 1', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('T1-F2-01: открытие /play/:token отображает стартовый экран IntroPlayer', async ({ page }) => {
    const calls = await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await waitForHydration(page)

    await expect(page.locator('.intro-player__type')).toHaveText(/Заполнение пропусков/i)
    await expect(page.locator('.intro-player__title')).toHaveText(SIMPLE_THREE.title)
    await expect(page.locator('.intro-player__hint')).toBeVisible()
    await expect(page.locator('.intro-player__start-button')).toHaveText('Начать')
    await expect(page.locator('.intro-player__skip')).toHaveText('Пропустить заставку')
    expect(calls.get).toBe(1)
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F2-02: старт интро открывает связный текст с 3 пустыми пропусками и банком слов', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await expect(blankSlots(page)).toHaveCount(3)
    for (const word of SIMPLE_THREE.words) {
      await expect(wordChip(page, word)).toBeVisible()
    }
    await expect(page.locator('.entrance-card')).toContainText('coffee, and')
  })

  test('T1-F2-03: проверка отсутствия утечки ответов (blanks/correct) в GET /api/play/:token и в DOM', async ({ page }) => {
    const calls = await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await expect(blankSlots(page)).toHaveCount(3)

    expect(calls.rawGetBodies).toHaveLength(1)
    const parsedGet = JSON.parse(calls.rawGetBodies[0] ?? '{}') as Record<string, unknown>
    expect(parsedGet).not.toHaveProperty('blanks')
    expect(parsedGet).not.toHaveProperty('correct')
    expect(parsedGet).not.toHaveProperty('answers')
    expect(Array.isArray(parsedGet.words)).toBe(true)
    expect(Array.isArray(parsedGet.segments)).toBe(true)

    const leakCount = await page.locator('.entrance-card [data-answer], .entrance-card [data-correct]').count()
    expect(leakCount).toBe(0)
  })

  test('T1-F2-04: POST /api/play/:token/fill-blanks/finish получает ответы строго в порядке пропусков текста', async ({ page }) => {
    const calls = await mockPlayApi(page, {
      words: ['walk', 'wake up', 'drink'],
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toEqual([{ version: VERSION_V1, answers: ['wake up', 'drink', 'walk'] }])
    expect(calls.unexpected).toEqual([])
  })

  test('T1-F2-05: диалог правил «Как играть» содержит 3 шага и заметку об оценивании, закрывается кнопкой и Esc', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await waitForHydration(page)

    await page.getByRole('button', { name: 'Как играть' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.intro-player__rules li')).toHaveCount(3)
    await expect(dialog).toContainText(/Оценка зависит только от доли правильных ответов/i)

    await dialog.getByRole('button', { name: 'Понятно' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Как играть' }).click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('T1-F2-06: PlayPanel под проигрывателем отображает название, копирует ссылку и содержит «Создать задание»', async ({ page }) => {
    await spyClipboard(page)
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await waitForHydration(page)

    const panel = page.locator('.play-panel')
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('heading', { name: SIMPLE_THREE.title })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Создать задание' })).toBeVisible()

    await panel.getByRole('button', { name: 'Поделиться с учащимися' }).click()
    const dialog = page.locator('.app-dialog[open]')
    await dialog.getByRole('button', { name: 'Скопировать ссылку' }).click()
    await expect(dialog.getByRole('status')).toHaveText('Ссылка скопирована')
    expect(await readCopiedText(page)).toContain(`/play/${SHARE_TOKEN}`)
  })

  test('T1-F3-01: тап — слово выбирается (aria-pressed) и ставится в пустой пропуск, счётчик обновляется', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const chip = wordChip(page, 'drink')
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')

    await blankSlot(page, 0).click()
    await expect(blankSlot(page, 0)).toHaveText('drink')
    await expect(wordChip(page, 'drink')).toHaveCount(0)
    await expect(progressCounter(page)).toHaveText('1 / 3')
  })

  test('T1-F3-02: заполнение всех пропусков тапом активирует «Проверить» и отправляет результат', async ({ page, isMobile }) => {
    const calls = await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await expectCheckUnavailable(page, isMobile)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await expectCheckUnavailable(page, isMobile)
    await tapPlaceWord(page, 'walk', 2)

    await expect(progressCounter(page)).toHaveText('3 / 3')
    await expect(visibleCheckButton(page)).toBeEnabled()
    await visibleCheckButton(page).click()

    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toHaveLength(1)
  })

  test('T1-F3-03: pointer drag-and-drop переносит слово из банка в пустой пропуск', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await dragByPointer(page, wordChip(page, 'drink'), blankSlot(page, 1))

    await expect(blankSlot(page, 1)).toHaveText('drink')
    await expect(wordChip(page, 'drink')).toHaveCount(0)
    await expect(progressCounter(page)).toHaveText('1 / 3')
  })

  test('T1-F3-04: перенос поставленного слова из одного пропуска в другой пустой пропуск тапом', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await tapPlaceWord(page, 'drink', 0)
    await expect(blankSlot(page, 0)).toHaveText('drink')

    await blankSlot(page, 0).click()
    await expect(blankSlot(page, 0)).toHaveAttribute('aria-pressed', 'true')
    await blankSlot(page, 1).click()

    await expect(blankSlot(page, 1)).toHaveText('drink')
    await expect(blankSlot(page, 0)).not.toHaveText('drink')
    await expect(progressCounter(page)).toHaveText('1 / 3')
  })

  test('T1-F3-05: возврат поставленного слова обратно в банк через клавишу Delete / кнопку возврата и aria-live', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await tapPlaceWord(page, 'drink', 0)
    await expect(progressCounter(page)).toHaveText('1 / 3')

    await blankSlot(page, 0).focus()
    await page.keyboard.press('Delete')

    await expect(wordChip(page, 'drink')).toBeVisible()
    await expect(blankSlot(page, 0)).not.toHaveText('drink')
    await expect(progressCounter(page)).toHaveText('0 / 3')
    await expect(page.locator('.intro-player [aria-live="polite"]')).not.toBeEmpty()
  })

  test('T1-F3-06: перетаскивание всех слов по пропускам с последующей проверкой', async ({ page }) => {
    const calls = await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await dragByPointer(page, wordChip(page, 'wake up'), blankSlot(page, 0))
    await dragByPointer(page, wordChip(page, 'drink'), blankSlot(page, 1))
    await dragByPointer(page, wordChip(page, 'walk'), blankSlot(page, 2))

    await expect(progressCounter(page)).toHaveText('3 / 3')
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toEqual([{ version: VERSION_V1, answers: ['wake up', 'drink', 'walk'] }])
  })

  test('T1-F4-01: экран результата отображает 100%, оценку и число верных пропусков', async ({ page }) => {
    await mockPlayApi(page, { gradingScale: 'five' })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText('100%')).toBeVisible()
    await expect(page.getByText('Оценка: 5')).toBeVisible()
    await expect(page.getByText('Верно: 3 из 3')).toBeVisible()
  })

  test('T1-F4-02: при gradingScale=null бейдж оценки скрыт на экране результата', async ({ page }) => {
    await mockPlayApi(page, { gradingScale: null })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'walk', 1)
    await tapPlaceWord(page, 'drink', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText('33%')).toBeVisible()
    await expect(page.getByText('Верно: 1 из 3')).toBeVisible()
    await expect(page.getByText(/^Оценка:/)).toHaveCount(0)
  })

  test('T1-F4-03: showAnswers=true показывает разбор каждого пропуска с отметкой и правильным словом', async ({ page }) => {
    await mockPlayApi(page, { showAnswers: true })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'walk', 1)
    await tapPlaceWord(page, 'drink', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText('33%')).toBeVisible()
    await expect(page.locator('.intro-player')).toContainText('✓')
    await expect(page.locator('.intro-player')).toContainText('✗')
    await expect(page.locator('.intro-player')).toContainText('drink')
    await expect(page.locator('.intro-player')).toContainText('walk')
  })

  test('T1-F4-04: showAnswers=false скрывает разбор и не раскрывает правильные ответы', async ({ page }) => {
    await mockPlayApi(page, { showAnswers: false })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'walk', 1)
    await tapPlaceWord(page, 'drink', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText('33%')).toBeVisible()
    await expect(page.locator('.intro-player')).toContainText(/не показываются|not shown/i)
    await expect(page.locator('.intro-player')).not.toContainText('✓')
    await expect(page.locator('.intro-player')).not.toContainText('✗')
  })

  test('T1-F4-05: секундомер (stopwatch) отсчитывает время и показывает итог на экране результата', async ({ page }) => {
    await page.clock.install()
    await mockPlayApi(page, { timer: { mode: 'stopwatch' } })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const timer = page.getByRole('timer')
    await expect(timer).toContainText('0:00')
    await page.clock.runFor(15_000)
    await expect(timer).toContainText('0:15')

    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText(/^Время: 0:1[5-9]$/)).toBeVisible()
  })

  test('T1-F4-06: кнопка «Пройти ещё раз» сбрасывает доску и перезагружает задание с API', async ({ page, isMobile }) => {
    const calls = await mockPlayApi(page, {
      secondGetWords: ['drink', 'walk', 'wake up'],
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()

    await page.getByRole('button', { name: 'Пройти ещё раз' }).click()

    await expect.poll(() => calls.get).toBe(2)
    await expect(progressCounter(page)).toHaveText('0 / 3')
    await expectCheckUnavailable(page, isMobile)
    await expect(wordChip(page, 'drink')).toBeVisible()
  })

  test('T1-F6-01: тёмный стиль nataskium-night применяет тёмные токены --g-*', async ({ page }) => {
    await mockPlayApi(page, { introTheme: 'nataskium-night' })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const tokens = await readComputedTokens(page)
    expect(tokens.isLight).toBe(false)
    expect(tokens.text.toLowerCase()).toMatch(/^#fff(fff)?$/)
    expect(tokens.sticky.toLowerCase()).toBe('#171b3a')
  })

  test('T1-F6-02: светлый стиль nataskium-day добавляет .intro-player--light и светлые токены --g-*', async ({ page }) => {
    await mockPlayApi(page, { introTheme: 'nataskium-day' })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const tokens = await readComputedTokens(page)
    expect(tokens.isLight).toBe(true)
    expect(tokens.text.toLowerCase()).toBe('#1a2140')
  })

  test('T1-F6-03: на desktop банк слов располагается СЛЕВА от связного текста, «Проверить» в нижней полосе', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'проверка широкой десктопной раскладки')
    await page.setViewportSize({ width: 1280, height: 800 })
    await mockPlayApi(page, {
      title: CHORES_STORY.title,
      segments: CHORES_STORY.segments,
      words: CHORES_STORY.words,
      blanks: CHORES_STORY.blanks,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const bankBox = await wordBankList(page).boundingBox()
    const firstSlotBox = await blankSlot(page, 0).boundingBox()
    if (bankBox === null || firstSlotBox === null) throw new Error('Missing geometry on desktop')
    expect(bankBox.x + bankBox.width).toBeLessThanOrEqual(firstSlotBox.x + 1)
    await expect(visibleCheckButton(page)).toHaveCount(1)
  })

  test('T1-F6-04: на мобильном 375px липкий лоток банка слов НАД текстом и нулевой горизонтальный скролл', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'проверка мобильной раскладки 375px')
    await page.setViewportSize({ width: 375, height: 812 })
    await mockPlayApi(page, {
      title: CHORES_STORY.title,
      segments: CHORES_STORY.segments,
      words: CHORES_STORY.words,
      blanks: CHORES_STORY.blanks,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const bankBox = await wordBankList(page).boundingBox()
    const firstSlotBox = await blankSlot(page, 0).boundingBox()
    if (bankBox === null || firstSlotBox === null) throw new Error('Missing geometry on 375px')
    expect(bankBox.y + bankBox.height).toBeLessThanOrEqual(firstSlotBox.y + 1)
    await expect(visibleCheckButton(page)).toHaveCount(0)
    await assertZeroHorizontalOverflow(page)

    for (const [index, word] of CHORES_STORY.blanks.entries()) await tapPlaceWord(page, word, index)
    await expect(visibleCheckButton(page)).toHaveCount(1)
    await assertZeroHorizontalOverflow(page)
  })

  test('T1-F6-05: локализация экрана игры и результата во всех 4 локалях (ru, en, de, fr, включая NBSP \\u00a0)', async ({ browser }) => {
    const cases = [
      {
        locale: 'ru-RU',
        path: `/play/${SHARE_TOKEN}`,
        typeName: 'Заполнение пропусков',
        check: 'Проверить',
        percent: '100%',
        grade: 'Оценка: 5',
        correctOf: 'Верно: 3 из 3',
      },
      {
        locale: 'en-US',
        path: `/en/play/${SHARE_TOKEN}`,
        typeName: 'Fill in the blanks',
        check: 'Check',
        percent: '100%',
        grade: 'Grade: 5',
        correctOf: 'Correct: 3 of 3',
      },
      {
        locale: 'de-DE',
        path: `/de/play/${SHARE_TOKEN}`,
        typeName: 'Lückentext',
        check: 'Prüfen',
        percent: '100\u00a0%',
        grade: 'Note: 5',
        correctOf: 'Richtig: 3 von 3',
      },
      {
        locale: 'fr-FR',
        path: `/fr/play/${SHARE_TOKEN}`,
        typeName: 'Texte à trous',
        check: 'Vérifier',
        percent: '100\u00a0%',
        grade: 'Note\u00a0: 5',
        correctOf: 'Correct\u00a0: 3 sur 3',
      },
    ] as const

    for (const item of cases) {
      const context = await browser.newContext({ locale: item.locale })
      try {
        const page = await context.newPage()
        await mockPlayApi(page, { gradingScale: 'five' })

        await page.goto(item.path)
        await expect(page.locator('.intro-player__type')).toHaveText(item.typeName)
        await startIntro(page)

        await tapPlaceWord(page, 'wake up', 0)
        await tapPlaceWord(page, 'drink', 1)
        await tapPlaceWord(page, 'walk', 2)
        await expect(visibleCheckButton(page)).toHaveText(item.check)
        await visibleCheckButton(page).click()

        const player = page.locator('.intro-player')
        await expect(player.getByText(item.percent, { exact: true })).toBeVisible()
        await expect(player.getByText(item.grade, { exact: true })).toBeVisible()
        await expect(player.getByText(item.correctOf, { exact: true })).toBeVisible()

        const resultText = await player.textContent()
        expect(resultText).toContain(item.percent)
        expect(resultText).toContain(item.grade)
        expect(resultText).toContain(item.correctOf)
      } finally {
        await context.close()
      }
    }
  })

  test('T1-F6-06: страницы /games/fill-blanks во всех 4 локалях открываются с локализованным h1', async ({ browser }) => {
    const cases = [
      { path: '/games/fill-blanks', heading: 'Заполнение пропусков' },
      { path: '/en/games/fill-blanks', heading: 'Fill in the blanks' },
      { path: '/de/games/fill-blanks', heading: 'Lückentext' },
      { path: '/fr/games/fill-blanks', heading: 'Texte à trous' },
    ] as const

    for (const item of cases) {
      const context = await browser.newContext({ locale: 'ru-RU' })
      try {
        const page = await context.newPage()
        await page.route('**/api/library**', (route) => route.fulfill({ json: { quizzes: [], page: 1, hasNext: false } }))
        await page.route('**/api/library/groups', (route) => route.fulfill({ json: { groups: [] } }))

        await page.goto(item.path)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.heading)
      } finally {
        await context.close()
      }
    }
  })
})

test.describe('F2–F6 граничные и ошибочные сценарии: Tier 2', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('T2-F2-01: недействительный или удалённый shareToken (404) показывает alert без кнопки «Начать»', async ({ page }) => {
    await mockPlayApi(page, { getStatuses: [404] })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await expect(page.getByRole('alert')).toHaveText('Задание не найдено или удалено')
    await expect(page.locator('.intro-player__start-button')).toHaveCount(0)
  })

  test('T2-F2-02: сетевая ошибка 500 при первой загрузке и успешный «Повторить»', async ({ page }) => {
    const calls = await mockPlayApi(page, { getStatuses: [500, 200] })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await expect(page.getByRole('alert')).toHaveText('Не получилось, попробуйте ещё раз')

    await page.getByRole('button', { name: 'Повторить' }).click()
    await expect(page.locator('.intro-player__start-button')).toBeVisible()
    expect(calls.get).toBe(2)
  })

  test('T2-F2-03: устаревшая версия (409) при finish показывает «Начать заново» и подгружает новую версию', async ({ page }) => {
    const calls = await mockPlayApi(page, {
      finishStatuses: [409, 200],
      secondGetVersion: VERSION_V2,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByRole('alert')).toHaveText('Задание изменилось, начните заново')
    await page.getByRole('button', { name: 'Начать заново' }).click()

    await expect.poll(() => calls.get).toBe(2)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish[1]?.version).toBe(VERSION_V2)
  })

  test('T2-F2-04: временная ошибка 500 на finish и повтор отправляет те же ответы без потери прогресса', async ({ page }) => {
    const calls = await mockPlayApi(page, {
      finishStatuses: [500, 200],
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByRole('alert')).toHaveText('Не получилось, попробуйте ещё раз')
    await page.getByRole('button', { name: 'Повторить' }).click()

    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toHaveLength(2)
    expect(calls.finish[0]).toEqual(calls.finish[1])
  })

  test('T2-F2-05: XSS-нагрузка в segments и words экранируется как обычный текст без выполнения скрипта', async ({ page }) => {
    const xssSeg = '<b>Hi</b> <script>window.__xss=1</script> '
    const xssWord = '<img src=x onerror="window.__xss=2">'
    await mockPlayApi(page, {
      segments: [xssSeg, ' middle ', ''],
      blanks: [xssWord, 'safe'],
      words: ['safe', xssWord],
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await expect(page.locator('.entrance-card')).toContainText('<b>Hi</b>')
    await expect(wordChip(page, xssWord)).toBeVisible()
    expect(await page.locator('.intro-player script').count()).toBe(0)
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  })

  test('T2-F2-06: пропуски в самом начале и самом конце текста (segments[0]==="" и segments[N]==="")', async ({ page }) => {
    await mockPlayApi(page, {
      segments: ['', ' middle ', ''],
      blanks: ['first', 'last'],
      words: ['last', 'first'],
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await expect(blankSlots(page)).toHaveCount(2)
    await tapPlaceWord(page, 'first', 0)
    await tapPlaceWord(page, 'last', 1)
    await expect(blankSlot(page, 0)).toHaveText('first')
    await expect(blankSlot(page, 1)).toHaveText('last')
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()
  })

  test('T2-F3-01: многословная фраза «hang out» и длинное слово (60 символов) без обрезания и overflow на 375px и 1280px', async ({ page }) => {
    const longWord = 'supercalifragilisticexpialidociouswordsixtycharacterslongest'
    await mockPlayApi(page, {
      segments: ['We ', ' today and use ', '.'],
      blanks: ['hang out', longWord],
      words: [longWord, 'hang out'],
    })

    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await expect(wordChip(page, 'hang out')).toBeVisible()
    await expect(wordChip(page, longWord)).toBeVisible()
    await assertZeroHorizontalOverflow(page)

    await tapPlaceWord(page, 'hang out', 0)
    await tapPlaceWord(page, longWord, 1)
    await assertZeroHorizontalOverflow(page)

    await page.setViewportSize({ width: 1280, height: 800 })
    await assertZeroHorizontalOverflow(page)
  })

  test('T2-F3-02: замена занятого пропуска тапом возвращает старое слово в банк', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await tapPlaceWord(page, 'drink', 0)
    await expect(blankSlot(page, 0)).toHaveText('drink')
    await expect(wordChip(page, 'drink')).toHaveCount(0)

    await tapPlaceWord(page, 'wake up', 0)
    await expect(blankSlot(page, 0)).toHaveText('wake up')
    await expect(wordChip(page, 'drink')).toBeVisible()
    await expect(progressCounter(page)).toHaveText('1 / 3')
  })

  test('T2-F3-03: замена занятого пропуска через pointer drag-and-drop возвращает старое слово в банк', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await dragByPointer(page, wordChip(page, 'drink'), blankSlot(page, 0))
    await expect(blankSlot(page, 0)).toHaveText('drink')

    await dragByPointer(page, wordChip(page, 'wake up'), blankSlot(page, 0))
    await expect(blankSlot(page, 0)).toHaveText('wake up')
    await expect(wordChip(page, 'drink')).toBeVisible()
    await expect(progressCounter(page)).toHaveText('1 / 3')
  })

  test('T2-F3-04: перетаскивание слова из пропуска 0 в пустой пропуск 1 и в занятый пропуск 2', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await dragByPointer(page, wordChip(page, 'wake up'), blankSlot(page, 0))
    await dragByPointer(page, wordChip(page, 'walk'), blankSlot(page, 2))

    await dragByPointer(page, blankSlot(page, 0), blankSlot(page, 1))
    await expect(blankSlot(page, 1)).toHaveText('wake up')
    await expect(blankSlot(page, 0)).not.toHaveText('wake up')

    await dragByPointer(page, blankSlot(page, 1), blankSlot(page, 2))
    await expect(blankSlot(page, 2)).toHaveText('wake up')
    await expect(wordChip(page, 'walk')).toBeVisible()
    await expect(progressCounter(page)).toHaveText('1 / 3')
  })

  test('T2-F3-05: перетаскивание поставленного слова из пропуска обратно в лоток банка слов', async ({ page, isMobile }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await expect(visibleCheckButton(page)).toBeEnabled()

    const trayTarget = page.locator('.entrance-card').getByText(ALL_PLACED_RE)
    await dragByPointer(page, blankSlot(page, 0), trayTarget)

    await expect(wordChip(page, 'wake up')).toBeVisible()
    await expect(progressCounter(page)).toHaveText('2 / 3')
    await expectCheckUnavailable(page, isMobile)
  })

  test('T2-F3-06: отмена выбора и перетаскивания по Escape или отпусканию вне цели', async ({ page }) => {
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const chip = wordChip(page, 'drink')
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(chip).toHaveAttribute('aria-pressed', 'false')

    const box = await chip.boundingBox()
    if (box === null) throw new Error('Missing chip box')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 20, { steps: 4 })
    await page.keyboard.press('Escape')
    await page.mouse.up()

    await expect(wordChip(page, 'drink')).toBeVisible()
    await expect(progressCounter(page)).toHaveText('0 / 3')
  })

  for (const [theme, normalColor, warningColor] of [
    ['nataskium-day', 'rgb(69, 115, 244)', 'rgb(161, 59, 90)'],
    ['nataskium-night', 'rgb(255, 255, 255)', 'rgb(233, 141, 52)'],
  ] as const) {
    test(`цвет кольца таймера ${theme} при обычном и малом остатке`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.clock.install()
      await mockPlayApi(page, { introTheme: theme, timer: { mode: 'limit', seconds: 60 } })
      await page.goto(`/play/${SHARE_TOKEN}`)
      await startIntro(page)
      const ring = page.locator('.play-timer__fill')
      await expect(ring).toBeVisible()
      await expect(ring).toHaveCSS('stroke', normalColor)
      await page.clock.fastForward(46_000)
      await expect(page.getByRole('timer')).toHaveClass(/play-timer--low/)
      await expect(ring).toHaveCSS('stroke', warningColor)
    })
  }

  test('T2-F4-01: частичное заполнение + истечение лимита 60 с отправляет null для пустых пропусков', async ({ page }) => {
    await page.clock.install()
    const calls = await mockPlayApi(page, {
      segments: ['1 ', ' 2 ', ' 3 ', ' 4 ', '.'],
      blanks: ['one', 'two', 'three', 'four'],
      words: ['four', 'two', 'one', 'three'],
      timer: { mode: 'limit', seconds: 60 },
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await expect(page.getByRole('timer')).toContainText('1:00')

    await tapPlaceWord(page, 'one', 0)
    await tapPlaceWord(page, 'three', 2)

    await page.clock.runFor(46_000)
    await expect(page.locator('.play-timer--low')).toBeVisible()
    expect(calls.finish).toHaveLength(0)

    await page.clock.runFor(14_000)
    await expect.poll(() => calls.finish.length).toBe(1)
    expect(calls.finish[0]?.answers).toEqual(['one', null, 'three', null])
  })

  test('T2-F4-02: результат при истечении времени показывает timedOutNote и разбор для пустых пропусков', async ({ page }) => {
    await page.clock.install()
    await mockPlayApi(page, {
      segments: ['1 ', ' 2 ', ' 3 ', ' 4 ', '.'],
      blanks: ['one', 'two', 'three', 'four'],
      words: ['four', 'two', 'one', 'three'],
      timer: { mode: 'limit', seconds: 60 },
      showAnswers: true,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'one', 0)
    await tapPlaceWord(page, 'three', 2)

    await page.clock.runFor(60_000)

    await expect(page.getByText('50%')).toBeVisible()
    await expect(page.locator('.intro-player')).toContainText(/Время вышло/i)
    await expect(page.locator('.intro-player')).toContainText('two')
    await expect(page.locator('.intro-player')).toContainText('four')
  })

  test('T2-F4-03: двойной клик «Проверить» при медленном ответе отправляет только 1 POST /finish', async ({ page }) => {
    const calls = await mockPlayApi(page, { finishDelayMs: LONG_PRESS_DELAY_MS })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)

    const checkBtn = visibleCheckButton(page)
    await checkBtn.dblclick()

    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toHaveLength(1)
  })

  test('T2-F4-04: округление процента вниз (floor: 5/7 = 71%, 6/7 = 85%) и точные пороги шкалы', async ({ page }) => {
    const calls = await mockPlayApi(page, {
      title: CHORES_STORY.title,
      segments: CHORES_STORY.segments,
      blanks: CHORES_STORY.blanks,
      words: CHORES_STORY.words,
      gradingScale: 'five',
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    // 5 верных, 2 переставлены -> 71.428% -> floor 71%, оценка 4
    const fiveRight = ['feed', 'water', 'clear', 'load', 'vacuum', 'make', 'hang out']
    for (let i = 0; i < fiveRight.length; i += 1) {
      await tapPlaceWord(page, fiveRight[i] ?? '', i)
    }
    await visibleCheckButton(page).click()

    await expect(page.getByText('71%')).toBeVisible()
    await expect(page.getByText('Оценка: 4')).toBeVisible()
    await expect(page.getByText('Верно: 5 из 7')).toBeVisible()

    // 6 верных? В перестановке 1 слово не может быть единственным неверным, но кастомный ответ сервера 6/7 проверяет floor(85.714%) = 85%
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await mockPlayApi(page, {
      title: CHORES_STORY.title,
      segments: CHORES_STORY.segments,
      blanks: CHORES_STORY.blanks,
      words: CHORES_STORY.words,
      customFinishResult: () => ({
        result: computeFillBlanksResult(
          ['feed', 'water', 'clear', 'load', 'vacuum', 'hang out', 'wrong'],
          CHORES_STORY.blanks,
          'five',
        ).result,
      }),
    })
    await page.reload()
    await startIntro(page)
    for (let i = 0; i < CHORES_STORY.blanks.length; i += 1) {
      await tapPlaceWord(page, CHORES_STORY.blanks[i] ?? '', i)
    }
    await visibleCheckButton(page).click()
    await expect(page.getByText('85%')).toBeVisible()
    await expect(page.getByText('Оценка: 5')).toBeVisible()
    expect(calls.finish).toHaveLength(1)
  })

  test('T2-F4-05: 0% при всех неверных ответах и минимальная оценка по шкале', async ({ page }) => {
    await mockPlayApi(page, { gradingScale: 'five', showAnswers: true })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'drink', 0)
    await tapPlaceWord(page, 'walk', 1)
    await tapPlaceWord(page, 'wake up', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByText('0%')).toBeVisible()
    await expect(page.getByText('Оценка: 2')).toBeVisible()
    await expect(page.getByText('Верно: 0 из 3')).toBeVisible()
    await expect(page.locator('.intro-player')).not.toContainText('✓')
  })

  test('T2-F4-06: защита от гонки таймера, пока ручной POST /finish уже в полёте', async ({ page }) => {
    await page.clock.install()
    const calls = await mockPlayApi(page, {
      timer: { mode: 'limit', seconds: 60 },
      finishDelayMs: 400,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await page.clock.runFor(52_000)

    const finishInFlight = page.waitForRequest((req) => req.url().includes('/fill-blanks/finish'))
    await visibleCheckButton(page).click()
    await finishInFlight
    await page.clock.runFor(10_000)

    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toHaveLength(1)
    await expect(page.locator('.intro-player')).not.toContainText(/Время вышло/i)
  })

  test('T2-F6-01: сохранение переносов строк (\\n) в тексте — сегменты лежат на разных вертикальных строках', async ({ page }) => {
    await mockPlayApi(page, {
      title: CHORES_STORY.title,
      segments: CHORES_STORY.segments,
      words: CHORES_STORY.words,
      blanks: CHORES_STORY.blanks,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const slot0 = await blankSlot(page, 0).boundingBox()
    const slot1 = await blankSlot(page, 1).boundingBox()
    const slot6 = await blankSlot(page, 6).boundingBox()
    if (slot0 === null || slot1 === null || slot6 === null) throw new Error('Missing blank slots geometry')
    expect(slot1.y).toBeGreaterThan(slot0.y)
    expect(slot6.y).toBeGreaterThan(slot1.y)
  })

  test('T2-F6-02: узкий экран 320px без горизонтального скролла на /play, /games/fill-blanks и /teacher/fill-blanks/new', async ({ page }) => {
    await signInOnReload(page)
    await mockPlayApi(page)
    await page.route('**/api/library**', (route) => route.fulfill({ json: { quizzes: [], page: 1, hasNext: false } }))
    await page.route('**/api/library/groups', (route) => route.fulfill({ json: { groups: [] } }))

    await page.setViewportSize({ width: 320, height: 640 })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await assertZeroHorizontalOverflow(page)

    await page.goto('/games/fill-blanks')
    await waitForHydration(page)
    await assertZeroHorizontalOverflow(page)

    await page.goto('/teacher/fill-blanks/new')
    await waitForHydration(page)
    await assertZeroHorizontalOverflow(page)
  })

  test('T2-F6-03: максимальный банк из 20 слов скроллится внутри лотка на 375px и 1280px без overflow страницы', async ({ page }) => {
    const twentyBlanks = Array.from({ length: 20 }, (_, i) => `word${i + 1}`)
    const twentyOneSegments = Array.from({ length: 21 }, (_, i) => (i === 0 ? 'Line 1 ' : '\nNext '))
    await mockPlayApi(page, {
      title: 'Twenty Words',
      segments: twentyOneSegments,
      blanks: twentyBlanks,
      words: [...twentyBlanks].reverse(),
    })

    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await expect(blankSlots(page)).toHaveCount(20)
    await assertZeroHorizontalOverflow(page)

    await page.setViewportSize({ width: 1280, height: 800 })
    await assertZeroHorizontalOverflow(page)
    await expect(visibleCheckButton(page)).toBeInViewport()
  })

  test('T2-F6-04: граница планшета 768px переключает банк слов в левую колонку', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const bankBox = await wordBankList(page).boundingBox()
    const slotBox = await blankSlot(page, 0).boundingBox()
    if (bankBox === null || slotBox === null) throw new Error('Missing geometry at 768px')
    expect(bankBox.x + bankBox.width).toBeLessThanOrEqual(slotBox.x + 1)
  })

  test('T2-F6-05: несуществующий тип игры /games/non-existent отдаёт 404', async ({ page }) => {
    const response = await page.goto('/games/non-existent')
    expect(response?.status()).toBe(404)
  })

  test('T2-F6-06: экран результата в обеих темах (night и day) на 375px и 1280px с нулевым overflow', async ({ page }) => {
    for (const theme of ['nataskium-night', 'nataskium-day'] as const) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await mockPlayApi(page, { introTheme: theme, showAnswers: true })
      await page.setViewportSize({ width: 375, height: 812 })

      await page.goto(`/play/${SHARE_TOKEN}`)
      await startIntro(page)
      await tapPlaceWord(page, 'wake up', 0)
      await tapPlaceWord(page, 'walk', 1)
      await tapPlaceWord(page, 'drink', 2)
      await visibleCheckButton(page).click()

      await expect(page.getByText('33%')).toBeVisible()
      const tokens = await readComputedTokens(page)
      expect(tokens.isLight).toBe(theme === 'nataskium-day')
      await assertZeroHorizontalOverflow(page)

      await page.setViewportSize({ width: 1280, height: 800 })
      await assertZeroHorizontalOverflow(page)
    }
  })
})

test.describe('Tier 3: кросс-функциональные парные комбинации', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('T3-01: таймер limit × showAnswers=true — таймаут с частичным ответом показывает timedOutNote и разбор 4 пропусков', async ({ page }) => {
    await page.clock.install()
    const calls = await mockPlayApi(page, {
      segments: ['1 ', ' 2 ', ' 3 ', ' 4 ', '.'],
      blanks: ['one', 'two', 'three', 'four'],
      words: ['four', 'two', 'one', 'three'],
      timer: { mode: 'limit', seconds: 60 },
      showAnswers: true,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'one', 0)
    await tapPlaceWord(page, 'four', 1)

    await page.clock.runFor(60_000)

    await expect(page.getByText('25%')).toBeVisible()
    await expect(page.locator('.intro-player')).toContainText(/Время вышло/i)
    await expect(page.locator('.intro-player')).toContainText('✓')
    await expect(page.locator('.intro-player')).toContainText('✗')
    expect(calls.finish[0]?.answers).toEqual(['one', 'four', null, null])
  })

  test('T3-02: секундомер (stopwatch) ставится на паузу при открытом диалоге правил «Как играть»', async ({ page }) => {
    await page.clock.install()
    await mockPlayApi(page, { timer: { mode: 'stopwatch' } })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)

    const timer = page.getByRole('timer')
    await page.clock.runFor(10_000)
    await expect(timer).toContainText(/0:1\d/)

    await page.getByRole('button', { name: 'Как играть' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    const pausedAt = await timer.innerText()
    await page.clock.runFor(20_000)
    await expect(timer).toHaveText(pausedAt, { useInnerText: true })

    await page.getByRole('button', { name: 'Понятно' }).click()
    await page.clock.runFor(5_000)
    await expect(timer).toContainText(/0:1[5-9]/)

    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()
    await expect(page.getByText(/^Время: 0:1[5-9]$/)).toBeVisible()
  })

  test('T3-03: частичный балл 5/7 (71%) оценивается по всем 3 шкалам (five=4, ten=7, letter=C)', async ({ page }) => {
    const scales = [
      { scale: 'five' as const, expectedGrade: '4' },
      { scale: 'ten' as const, expectedGrade: '7' },
      { scale: 'letter' as const, expectedGrade: 'C' },
    ]
    const fiveRight = ['feed', 'water', 'clear', 'load', 'vacuum', 'make', 'hang out']

    for (const entry of scales) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await mockPlayApi(page, {
        title: CHORES_STORY.title,
        segments: CHORES_STORY.segments,
        blanks: CHORES_STORY.blanks,
        words: CHORES_STORY.words,
        gradingScale: entry.scale,
      })

      await page.goto(`/play/${SHARE_TOKEN}`)
      await startIntro(page)
      for (let i = 0; i < fiveRight.length; i += 1) {
        await tapPlaceWord(page, fiveRight[i] ?? '', i)
      }
      await visibleCheckButton(page).click()

      await expect(page.getByText('71%')).toBeVisible()
      await expect(page.getByText(`Оценка: ${entry.expectedGrade}`)).toBeVisible()
    }
  })

  test('T3-05: переключение темы в PlayPanel посреди игры сохраняет расставленные слова и обновляет --g-* токены', async ({ page }) => {
    await mockPlayApi(page, { introTheme: 'nataskium-night' })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)

    const nightTokens = await readComputedTokens(page)
    expect(nightTokens.isLight).toBe(false)

    await page.getByRole('radio', { name: 'Nataskium: день' }).check({ force: true })

    const dayTokens = await readComputedTokens(page)
    expect(dayTokens.isLight).toBe(true)
    expect(dayTokens.text).not.toBe(nightTokens.text)
    await expect(blankSlot(page, 0)).toHaveText('wake up')
    await expect(blankSlot(page, 1)).toHaveText('drink')
    await expect(wordChip(page, 'walk')).toBeVisible()

    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()
    await expect(page.getByText('100%')).toBeVisible()
  })

  test('T3-06: адаптивная геометрия на 1280x800 (банк слева) и 375x812 (лоток прилипает при прокрутке)', async ({ page }) => {
    const longSegments = [
      ...CHORES_STORY.segments.slice(0, -1),
      `${CHORES_STORY.segments[CHORES_STORY.segments.length - 1]}\n\n` +
        'After finishing the morning chores, check every room carefully before noon.\n' +
        'Put away the dry towels, wipe the kitchen counter, and sort the recycling bins.\n\n' +
        'In the afternoon, prepare the shopping list, organize the bookshelf, and sweep the porch.\n' +
        'By evening, the whole house will be tidy, calm, and ready for a quiet family dinner.\n\n' +
        'Before bedtime, lock the front door, turn off the hallway lights, and set the alarm clock.',
    ]
    await mockPlayApi(page, {
      title: CHORES_STORY.title,
      segments: longSegments,
      blanks: CHORES_STORY.blanks,
      words: CHORES_STORY.words,
    })

    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    const desktopBank = await wordBankList(page).boundingBox()
    const desktopSlot = await blankSlot(page, 0).boundingBox()
    if (desktopBank === null || desktopSlot === null) throw new Error('Missing desktop bounds')
    expect(desktopBank.x + desktopBank.width).toBeLessThanOrEqual(desktopSlot.x + 1)

    await page.setViewportSize({ width: 375, height: 812 })
    const content = page.locator('.intro-player__content')
    const contentBox = await content.boundingBox()
    const trayBefore = await wordBankList(page).boundingBox()
    const slotBefore = await blankSlot(page, 0).boundingBox()
    if (contentBox === null || trayBefore === null || slotBefore === null) throw new Error('Missing mobile bounds')
    expect(trayBefore.y + trayBefore.height).toBeLessThanOrEqual(slotBefore.y + 1)

    const scrollTop = await content.evaluate((el, distance) => {
      el.scrollBy(0, distance)
      return el.scrollTop
    }, STICKY_TRAY_SCROLL_PX)
    expect(scrollTop).toBeGreaterThan(0)

    const trayContainerAfter = await wordBankList(page).locator('..').boundingBox()
    const trayAfter = await wordBankList(page).boundingBox()
    const slotAfter = await blankSlot(page, 0).boundingBox()
    if (trayContainerAfter === null || trayAfter === null || slotAfter === null) throw new Error('Missing scrolled tray bounds')
    expect(trayContainerAfter.y).toBeGreaterThanOrEqual(contentBox.y - 1)
    expect(trayContainerAfter.y).toBeLessThanOrEqual(contentBox.y + 64)
    expect(trayAfter.y).toBeGreaterThanOrEqual(contentBox.y - 1)
    expect(trayAfter.y).toBeLessThan(trayBefore.y)
    expect(trayAfter.y).toBeLessThanOrEqual(contentBox.y + 130)
    expect(trayAfter.y).toBeLessThan(slotAfter.y)
    expect(slotAfter.y).toBeLessThan(slotBefore.y)
    expect(slotBefore.y - slotAfter.y).toBeGreaterThan(120)
    expect(slotBefore.y - slotAfter.y).toBeGreaterThan(trayBefore.y - trayAfter.y)
    await assertZeroHorizontalOverflow(page)
  })

  test('T3-07: полное прохождение исключительно с клавиатуры (Tab, Enter, Delete, Escape) + разбор и повтор', async ({ page }) => {
    const calls = await mockPlayApi(page)

    await page.goto(`/play/${SHARE_TOKEN}`)
    await page.locator('.intro-player__start-button').focus()
    await page.keyboard.press('Enter')

    await wordChip(page, 'wake up').focus()
    await page.keyboard.press('Enter')
    await expect(wordChip(page, 'wake up')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(wordChip(page, 'wake up')).toHaveAttribute('aria-pressed', 'false')

    await wordChip(page, 'wake up').focus()
    await page.keyboard.press('Enter')
    await blankSlot(page, 0).focus()
    await page.keyboard.press('Enter')
    await expect(blankSlot(page, 0)).toHaveText('wake up')

    await blankSlot(page, 0).focus()
    await page.keyboard.press('Delete')
    await expect(wordChip(page, 'wake up')).toBeVisible()

    for (const [word, index] of [['wake up', 0], ['drink', 1], ['walk', 2]] as const) {
      await wordChip(page, word).focus()
      await page.keyboard.press('Enter')
      await blankSlot(page, index).focus()
      await page.keyboard.press('Enter')
    }

    await visibleCheckButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('100%')).toBeVisible()
    expect(calls.finish).toHaveLength(1)

    await page.getByRole('button', { name: 'Пройти ещё раз' }).focus()
    await page.keyboard.press('Enter')
    await expect(progressCounter(page)).toHaveText('0 / 3')
  })
})

test.describe('Tier 3 анимация интро и таймер (без reducedMotion)', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('T3-10: реальное интро и вылет карточки удерживают таймер limit на 1:00 до приземления', async ({ page }) => {
    await mockPlayApi(page, { timer: { mode: 'limit', seconds: LIMIT_SECONDS } })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await waitForHydration(page)
    await page.locator('.intro-player__start-button').click()

    await expect(page.locator('.nataskium-scene__logo')).toBeVisible()
    await expect(page.locator('.entrance-card--entering')).toHaveCount(1, { timeout: INTRO_ANIMATION_TIMEOUT_MS })
    const timer = page.locator('.play-timer__time')
    await expect(timer).toHaveText('1:00')

    await expect(page.locator('.entrance-card--entering')).toHaveCount(0, { timeout: INTRO_ANIMATION_TIMEOUT_MS })
    expect(toTimerSeconds(await timer.innerText())).toBeGreaterThanOrEqual(MIN_SECONDS_AFTER_LANDING)
    await expect.poll(async () => toTimerSeconds(await timer.innerText()), { timeout: INTRO_ANIMATION_TIMEOUT_MS }).toBeLessThan(LIMIT_SECONDS)
  })
})

test.describe('Tier 4: сквозные пользовательские сценарии', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('T4-01: English Chores Story (эталон с образца — Desktop 1280x800, 7 пропусков, limit 60s, DnD + tap)', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 } })
    try {
      const page = await context.newPage()
      const calls = await mockPlayApi(page, {
        title: CHORES_STORY.title,
        segments: CHORES_STORY.segments,
        blanks: CHORES_STORY.blanks,
        words: CHORES_STORY.words,
        timer: { mode: 'limit', seconds: 60 },
        gradingScale: 'five',
        showAnswers: true,
        introTheme: 'nataskium-day',
      })

      await page.goto(`/play/${SHARE_TOKEN}`)
      await expect(page).toHaveURL(new RegExp(`/en/play/${SHARE_TOKEN}$`))
      await startIntro(page)

      await expect(page.getByRole('timer')).toContainText(/1:00|0:5\d/)
      await expect(wordChip(page, 'hang out')).toBeVisible()

      const bankBox = await wordBankList(page).boundingBox()
      const slot0Box = await blankSlot(page, 0).boundingBox()
      const slot1Box = await blankSlot(page, 1).boundingBox()
      if (bankBox === null || slot0Box === null || slot1Box === null) throw new Error('Missing layout geometry')
      expect(bankBox.x + bankBox.width).toBeLessThanOrEqual(slot0Box.x + 1)
      expect(slot1Box.y).toBeGreaterThan(slot0Box.y)

      for (let i = 0; i < 5; i += 1) {
        await dragByPointer(page, wordChip(page, CHORES_STORY.blanks[i] ?? ''), blankSlot(page, i))
      }
      await tapPlaceWord(page, CHORES_STORY.blanks[5] ?? '', 5)
      await tapPlaceWord(page, CHORES_STORY.blanks[6] ?? '', 6)

      await expect(progressCounter(page)).toHaveText('7 / 7')
      await visibleCheckButton(page).click()

      await expect(page.getByText('100%')).toBeVisible()
      await expect(page.getByText('Grade: 5')).toBeVisible()
      await expect(page.getByText('Correct: 7 of 7')).toBeVisible()
      expect(calls.finish).toEqual([{ version: VERSION_V1, answers: CHORES_STORY.blanks }])
    } finally {
      await context.close()
    }
  })

  test('T4-02: учитель создаёт с нуля → настраивает → копирует ссылку → ученик ошибается (50%), смотрит разбор и исправляет (100%)', async ({ browser, page }) => {
    await signInOnReload(page)
    await spyClipboard(page)

    const segments = ['Солнце ', ' утром, луна ', ' ночью, звёзды ', ' в небе, а ветер ', ' листья.']
    const blanks = ['встаёт', 'светит', 'мерцают', 'качает']

    const teacherCalls = await mockTeacherApi(page, {
      activity: buildTeacherPayload({
        title: 'Природа',
        segments,
        blanks,
        showAnswers: false,
        gradingScale: null,
        timer: { mode: 'none' },
      }),
    })

    await page.goto('/teacher/create')
    await waitForHydration(page)
    await page.getByRole('button', { name: /Заполнение пропусков/i }).click()
    await expect(page).toHaveURL(/\/teacher\/fill-blanks\/new$/)

    await setEditorContent(page, 'Природа', 'other', segments, blanks)
    await expect(page.locator('#quiz-show-answers')).toBeChecked()
    await page.locator('#quiz-grading').click()
    await page.locator('input[name="quiz-scale"][value="five"]').check()
    await page.locator('input[name="quiz-timer"][value="stopwatch"]').check()

    await page.getByRole('button', { name: /^Сохранить$/i }).click()
    await expect(page).toHaveURL(new RegExp(`/teacher/fill-blanks/${ACTIVITY_ID}$`))
    expect(teacherCalls.creates).toHaveLength(1)
    expect(teacherCalls.creates[0]).toMatchObject({ showAnswers: true, gradingScale: 'five', timer: { mode: 'stopwatch' } })

    await page.goto('/teacher')
    await waitForHydration(page)
    await page.getByRole('button', { name: 'Поделиться заданием «Природа»' }).click()
    await page.locator('.app-dialog[open]').getByRole('button', { name: 'Скопировать ссылку' }).click()
    await expect(page.locator('.app-dialog[open]').getByRole('status')).toHaveText('Ссылка скопирована')
    expect(teacherCalls.unexpected).toEqual([])
    const copiedLink = await readCopiedText(page)
    expect(copiedLink).toContain(`/play/${SHARE_TOKEN}`)

    const studentContext = await browser.newContext()
    try {
      const studentPage = await studentContext.newPage()
      const playCalls = await mockPlayApi(studentPage, {
        title: 'Природа',
        segments,
        blanks,
        words: ['качает', 'встаёт', 'мерцают', 'светит'],
        timer: { mode: 'stopwatch' },
        gradingScale: 'five',
        showAnswers: true,
      })

      const studentPath = copiedLink ? new URL(copiedLink).pathname : `/play/${SHARE_TOKEN}`
      await studentPage.goto(studentPath)
      await startIntro(studentPage)

      await tapPlaceWord(studentPage, 'встаёт', 0)
      await tapPlaceWord(studentPage, 'светит', 1)
      await tapPlaceWord(studentPage, 'качает', 2)
      await tapPlaceWord(studentPage, 'мерцают', 3)
      await visibleCheckButton(studentPage).click()

      await expect(studentPage.getByText('50%')).toBeVisible()
      await expect(studentPage.getByText('Оценка: 3')).toBeVisible()
      await expect(studentPage.locator('.intro-player')).toContainText('✓')
      await expect(studentPage.locator('.intro-player')).toContainText('✗')

      await studentPage.getByRole('button', { name: 'Пройти ещё раз' }).click()
      for (let i = 0; i < blanks.length; i += 1) {
        await tapPlaceWord(studentPage, blanks[i] ?? '', i)
      }
      await visibleCheckButton(studentPage).click()

      await expect(studentPage.getByText('100%')).toBeVisible()
      await expect(studentPage.getByText('Оценка: 5')).toBeVisible()
      expect(playCalls.unexpected).toEqual([])
    } finally {
      await studentContext.close()
    }
  })

  test('T4-03: мобильная сессия 375x812 (светлая тема, скролл, липкий лоток, тап + DnD + замена + возврат)', async ({ page }) => {
    const eightBlanks = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
    const nineSegments = [
      'Early in the morning, neighbors gather by the bakery and share ',
      ' fresh loaf before heading across the ',
      ' stone bridges. Soon the market opens with ',
      ' stalls of apples, bread, and herbs, while ',
      ' street musicians tune their guitars beside the ',
      ' fountain. Children count ',
      ' bright lanterns hanging above the square as ',
      ' buses arrive along the avenue, and ',
      ' cyclists glide past the flower shop.\n\n' +
        'By midday, the square fills with conversation as friends sit on wooden benches under tall chestnut trees.\n' +
        'They talk about weekend trips to the lake, compare recipes from old notebooks, and plan a picnic near the river.\n\n' +
        'Later in the afternoon, warm sunlight moves across the brick facades and turns every windowpane golden.\n' +
        'Shopkeepers water potted ferns by the doorways, sweep fallen petals from the pavement, and greet passing families.\n\n' +
        'When evening arrives, the street lamps flicker on one by one while the city settles into a calm rhythm.\n' +
        'Everyone heads home with baskets full of berries, warm pastries, and stories to tell around the kitchen table.',
    ]
    await mockPlayApi(page, {
      title: 'Long Mobile Story',
      segments: nineSegments,
      blanks: eightBlanks,
      words: [...eightBlanks].reverse(),
      introTheme: 'nataskium-day',
      showAnswers: true,
      gradingScale: 'five',
    })

    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`/play/${SHARE_TOKEN}`)
    await assertZeroHorizontalOverflow(page)
    await startIntro(page)

    const content = page.locator('.intro-player__content')
    const contentBox = await content.boundingBox()
    const trayBefore = await wordBankList(page).boundingBox()
    const slotBefore = await blankSlot(page, 0).boundingBox()
    if (contentBox === null || trayBefore === null || slotBefore === null) throw new Error('Missing mobile bounds')

    const scrollTop = await content.evaluate((el, distance) => {
      el.scrollBy(0, distance)
      return el.scrollTop
    }, STICKY_TRAY_LONG_STORY_SCROLL_PX)
    expect(scrollTop).toBeGreaterThan(0)

    const trayContainerAfter = await wordBankList(page).locator('..').boundingBox()
    const trayAfter = await wordBankList(page).boundingBox()
    const slotAfter = await blankSlot(page, 0).boundingBox()
    if (trayContainerAfter === null || trayAfter === null || slotAfter === null) throw new Error('Missing tray bounds')
    expect(trayContainerAfter.y).toBeGreaterThanOrEqual(contentBox.y - 1)
    expect(trayContainerAfter.y).toBeLessThanOrEqual(contentBox.y + 64)
    expect(trayAfter.y).toBeGreaterThanOrEqual(contentBox.y - 1)
    expect(trayAfter.y).toBeLessThan(trayBefore.y)
    expect(trayAfter.y).toBeLessThanOrEqual(contentBox.y + 130)
    expect(trayAfter.y).toBeLessThan(slotAfter.y)
    expect(slotAfter.y).toBeLessThan(slotBefore.y)
    expect(slotBefore.y - slotAfter.y).toBeGreaterThan(120)
    expect(slotBefore.y - slotAfter.y).toBeGreaterThan(trayBefore.y - trayAfter.y)

    await content.evaluate((el) => el.scrollTo(0, 0))
    await expect(blankSlot(page, 0)).toBeVisible()

    for (let i = 0; i < 4; i += 1) {
      await tapPlaceWord(page, eightBlanks[i] ?? '', i)
    }
    for (let i = 4; i < 8; i += 1) {
      await dragByPointer(page, wordChip(page, eightBlanks[i] ?? ''), blankSlot(page, i))
    }

    await blankSlot(page, 0).focus()
    await page.keyboard.press('Delete')
    await blankSlot(page, 1).click()
    await blankSlot(page, 0).click()
    await tapPlaceWord(page, 'one', 0)
    await tapPlaceWord(page, 'two', 1)

    await assertZeroHorizontalOverflow(page)
    await visibleCheckButton(page).click()

    await expect(page.getByText('100%')).toBeVisible()
    await assertZeroHorizontalOverflow(page)
  })

  test('T4-04: смена тёмной и светлой тем посреди игры с активным таймером limit 90s и проверкой результата', async ({ page }) => {
    await page.clock.install()
    await mockPlayApi(page, {
      segments: ['A ', ' B ', ' C ', ' D ', '.'],
      blanks: ['alpha', 'beta', 'gamma', 'delta'],
      words: ['delta', 'gamma', 'beta', 'alpha'],
      timer: { mode: 'limit', seconds: 90 },
      introTheme: 'nataskium-night',
      showAnswers: true,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    expect((await readComputedTokens(page)).isLight).toBe(false)

    await page.clock.runFor(10_000)
    await expect(page.getByRole('timer')).toContainText(/1:(20|1\d)/)

    await tapPlaceWord(page, 'alpha', 0)
    await tapPlaceWord(page, 'beta', 1)

    await page.getByRole('radio', { name: 'Nataskium: день' }).check({ force: true })
    expect((await readComputedTokens(page)).isLight).toBe(true)
    await expect(blankSlot(page, 0)).toHaveText('alpha')
    await expect(blankSlot(page, 1)).toHaveText('beta')

    await page.clock.runFor(5_000)
    await expect(page.getByRole('timer')).toContainText(/1:1[0-5]/)

    await tapPlaceWord(page, 'gamma', 2)
    await tapPlaceWord(page, 'delta', 3)
    await visibleCheckButton(page).click()

    await expect(page.getByText('100%')).toBeVisible()
    await page.getByRole('radio', { name: 'Nataskium: ночь' }).check({ force: true })
    expect((await readComputedTokens(page)).isLight).toBe(false)
  })

  test('T4-06: конкурентность и восстановление — 409 → Начать заново → 500 → Повторить → 200 → удаление → 404', async ({ page }) => {
    const calls = await mockPlayApi(page, {
      getStatuses: [200, 200, 404],
      finishStatuses: [409, 500, 200],
      secondGetVersion: VERSION_V2,
    })

    await page.goto(`/play/${SHARE_TOKEN}`)
    await startIntro(page)
    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByRole('alert')).toHaveText('Задание изменилось, начните заново')
    await page.getByRole('button', { name: 'Начать заново' }).click()
    await expect.poll(() => calls.get).toBe(2)

    await tapPlaceWord(page, 'wake up', 0)
    await tapPlaceWord(page, 'drink', 1)
    await tapPlaceWord(page, 'walk', 2)
    await visibleCheckButton(page).click()

    await expect(page.getByRole('alert')).toHaveText('Не получилось, попробуйте ещё раз')
    await page.getByRole('button', { name: 'Повторить' }).click()

    await expect(page.getByText('100%')).toBeVisible()

    await page.reload()
    await expect(page.getByRole('alert')).toHaveText('Задание не найдено или удалено')
  })
})
