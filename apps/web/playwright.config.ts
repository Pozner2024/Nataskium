import { defineConfig, devices } from '@playwright/test'
import { SITE_PORT, SITE_URL } from './tests/e2e/helpers/site'

const BUILD_TIMEOUT_MS = 300_000
const E2E_BUILD_DIR = 'node_modules/.cache/nuxt-e2e'

export default defineConfig({
  testDir: 'tests/e2e',
  // github — упавшие тесты видны на странице запуска, без чтения журнала
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  // Русский браузер: с английским корень сайта перенаправляет на /en. Определение языка проверяет languageSwitch.spec.ts
  use: { baseURL: SITE_URL, locale: 'ru-RU' },
  // Собранный сайт, а не nuxt dev: в dev страница загружает сотни отдельных файлов и не успевает за время ожидания тестов.
  // TEST оставляет в сборке /nat и другие dev-страницы, E2E_BUILD_DIR не даёт затереть .nuxt и .output
  webServer: {
    command: `npm run build && node ${E2E_BUILD_DIR}/output/server/index.mjs`,
    env: { TEST: 'true', E2E_BUILD_DIR, HOST: '127.0.0.1', PORT: String(SITE_PORT) },
    url: SITE_URL,
    reuseExistingServer: false,
    timeout: BUILD_TIMEOUT_MS,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
})
