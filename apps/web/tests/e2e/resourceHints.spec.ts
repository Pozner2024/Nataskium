import { expect, test } from '@playwright/test'

const PAGES = ['/', '/faq', '/games/quiz', '/play/abcdefghijklmnopqrstuv']
const MEDIA_FILE = /\.(webp|png|jpe?g|svg|gif|mp3|ogg|wav|m4a|mp4|webm)(\?|$)/
const MIN_CACHE_SECONDS = 86_400

function prefetched(html: string): string[] {
  return [...html.matchAll(/<link[^>]*rel="prefetch"[^>]*>/g)].map(([tag]) => /href="([^"]+)"/.exec(tag)?.[1] ?? '')
}

for (const path of PAGES) {
  test(`${path}: браузер не скачивает заранее картинки, звуки и ролики`, async ({ request }) => {
    const links = prefetched(await (await request.get(path)).text())

    expect(links.filter((href) => MEDIA_FILE.test(href))).toEqual([])
    expect(links.some((href) => href.endsWith('.js'))).toBe(true)
  })
}

test('переводы кешируются надолго: их адрес меняется вместе с текстами', async ({ page, request }) => {
  const messages = page.waitForRequest(/\/_i18n\/[^/]+\/ru\/messages\.json/)
  await page.goto('/auth/login')

  const response = await request.get((await messages).url())

  const maxAge = Number(/max-age=(\d+)/.exec(response.headers()['cache-control'] ?? '')?.[1])
  expect(maxAge).toBeGreaterThan(MIN_CACHE_SECONDS)
})
