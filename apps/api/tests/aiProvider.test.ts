import { describe, expect, it, vi } from 'vitest'
import { parseEnv } from '../src/shared/config'
import { ExternalServiceError } from '../src/shared/errors'
import { createAiProvider, makeOpenAiCompatibleProvider } from '../src/shared/infrastructure'

const BASE_DEV_ENV = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://qa:qa@127.0.0.1:5432/qa',
  JWT_SECRET: 'qa-fake-jwt-secret-0123456789abcdef',
  HMAC_SECRET: 'qa-fake-hmac-secret-0123456789abcdef',
  WEB_ORIGIN: 'http://localhost:3000',
}

const PROVIDER_CONFIG = {
  baseUrl: 'https://ai.example.test/v1',
  apiKey: 'sk-secret-test-key',
  model: 'qwen3-32b',
  timeoutMs: 10_000,
}

describe('makeOpenAiCompatibleProvider', () => {
  it('отправляет запрос в /chat/completions с Bearer-ключом и возвращает content', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"title":"Ok"}' } }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    const provider = makeOpenAiCompatibleProvider(PROVIDER_CONFIG, fetchMock as unknown as typeof fetch)

    const content = await provider.complete({
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'usr' },
      ],
      temperature: 0.7,
      maxTokens: 1024,
    })

    expect(content).toBe('{"title":"Ok"}')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://ai.example.test/v1/chat/completions')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-secret-test-key')
    expect(JSON.parse(init.body as string)).toEqual({
      model: 'qwen3-32b',
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'usr' },
      ],
      temperature: 0.7,
      max_tokens: 1024,
    })
  })

  it('бросает ExternalServiceError без ключа и URL при HTTP-ошибке провайдера', async () => {
    const fetchMock = vi.fn(async () => new Response('unauthorized', { status: 401 }))
    const provider = makeOpenAiCompatibleProvider(PROVIDER_CONFIG, fetchMock as unknown as typeof fetch)

    let caught: unknown
    try {
      await provider.complete({ messages: [{ role: 'user', content: 'hi' }], temperature: 0.5, maxTokens: 100 })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ExternalServiceError)
    const err = caught as ExternalServiceError
    expect(err.service).toBe('ai-provider')
    expect(err.status).toBe(401)
    expect(err.message).not.toContain('sk-secret-test-key')
    expect(err.message).not.toContain('ai.example.test')
  })

  it('бросает ExternalServiceError(status: null) при сетевом сбое / таймауте', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('network down')
    })
    const provider = makeOpenAiCompatibleProvider(PROVIDER_CONFIG, fetchMock as unknown as typeof fetch)

    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], temperature: 0.5, maxTokens: 100 }),
    ).rejects.toMatchObject({ name: 'ExternalServiceError', service: 'ai-provider', status: null })
  })

  it('бросает ExternalServiceError при пустом choices или невалидном JSON', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 }))
    const provider = makeOpenAiCompatibleProvider(PROVIDER_CONFIG, fetchMock as unknown as typeof fetch)

    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], temperature: 0.5, maxTokens: 100 }),
    ).rejects.toBeInstanceOf(ExternalServiceError)
  })
})

describe('createAiProvider и AI env', () => {
  it('возвращает null, если переменные AI не заданы', () => {
    const env = parseEnv(BASE_DEV_ENV)
    expect(createAiProvider(env)).toBeNull()
  })

  it('создаёт провайдер в dev с локальным http://host.docker.internal:1234/v1', () => {
    const env = parseEnv({
      ...BASE_DEV_ENV,
      AI_BASE_URL: 'http://host.docker.internal:1234/v1',
      AI_API_KEY: 'lm-studio',
      AI_MODEL: 'qwen3-14b-mlx',
    })
    expect(createAiProvider(env)).not.toBeNull()
  })

  it('отклоняет неполный набор AI_* переменных', () => {
    expect(() =>
      parseEnv({
        ...BASE_DEV_ENV,
        AI_BASE_URL: 'http://host.docker.internal:1234/v1',
      }),
    ).toThrow(/AI_BASE_URL, AI_API_KEY and AI_MODEL must be set together/)
  })

  it('в production требует https:// для AI_BASE_URL', () => {
    expect(() =>
      parseEnv({
        ...BASE_DEV_ENV,
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://nataskium.com',
        TRUSTED_PROXY_IPS: '172.20.0.2',
        RESEND_API_KEY: 're_12345678901234567890',
        EMAIL_FROM: 'noreply@nataskium.com',
        GOOGLE_CLIENT_ID: 'gid',
        GOOGLE_CLIENT_SECRET: 'gsec',
        GOOGLE_REDIRECT_URI: 'https://nataskium.com/api/auth/google/callback',
        YANDEX_S3_ENDPOINT: 'https://storage.yandexcloud.net',
        YANDEX_S3_BUCKET: 'nataskium-prod',
        YANDEX_S3_ACCESS_KEY: 'ak',
        YANDEX_S3_SECRET_KEY: 'sk',
        IMAGES_PUBLIC_BASE_URL: 'https://storage.yandexcloud.net/nataskium-prod',
        IMAGE_STORAGE_RECONCILE: 'true',
        AI_BASE_URL: 'http://insecure.example.test/v1',
        AI_API_KEY: 'key',
        AI_MODEL: 'qwen3-32b',
      }),
    ).toThrow(/AI_BASE_URL: must use https:\/\/ in production/)
  })
})
