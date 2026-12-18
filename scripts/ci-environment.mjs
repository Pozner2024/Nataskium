import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Only for the isolated CI runner')
const randomValue = () => randomBytes(32).toString('hex')
const values = {
  SITE_HOST: 'localhost',
  PUBLIC_BIND: '127.0.0.1',
  POSTGRES_PASSWORD: randomValue(),
  APP_DB_PASSWORD: randomValue(),
  JWT_SECRET: randomValue(),
  HMAC_SECRET: randomValue(),
  EMAIL_FROM: 'test@example.test',
  RESEND_API_KEY: 're_' + randomValue(),
  GOOGLE_CLIENT_ID: randomValue(),
  GOOGLE_CLIENT_SECRET: randomValue(),
  YANDEX_S3_ENDPOINT: 'https://storage.invalid',
  YANDEX_S3_BUCKET: 'ci-test',
  YANDEX_S3_ACCESS_KEY: randomValue(),
  YANDEX_S3_SECRET_KEY: randomValue(),
  IMAGES_PUBLIC_BASE_URL: 'https://storage.invalid/ci-test',
  IMAGE_STORAGE_RECONCILE: false,
  ASSISTANT_GUEST_AI_ENABLED: false,
}

writeFileSync('.env.smoke', Object.entries(values).map(([name, value]) => `${name}=${value}\n`).join(''), {
  flag: 'wx',
  mode: 0o600,
})
