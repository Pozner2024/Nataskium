import { defineConfig, devices } from '@playwright/test'

// Свой порт: на 3000 обычно запущен nuxt dev
const PORT = 3100
const BASE_URL = `http://localhost:${PORT}`
const BUILD_TIMEOUT_MS = 300_000
const E2E_BUILD_DIR = 'node_modules/.cache/nuxt-e2e'

export default defineConfig({
  testDir: 'tests/e2e',
  // github — упавшие тесты видны на странице запуска, без чтения журнала
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  // Русский браузер: с английским корень сайта перенаправляет на /en. Определение языка проверяет languageSwitch.spec.ts
  use: { baseURL: BASE_URL, locale: 'ru-RU' },
  // Собранный сайт, а не nuxt dev: в dev страница загружает сотни отдельных файлов и не успевает за время ожидания тестов.
  // TEST оставляет в сборке /nat и другие dev-страницы, E2E_BUILD_DIR не даёт затереть .nuxt и .output
  webServer: {
    command: `npm run build && node ${E2E_BUILD_DIR}/output/server/index.mjs`,
    env: { TEST: 'true', E2E_BUILD_DIR, PORT: String(PORT) },
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: BUILD_TIMEOUT_MS,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
})
