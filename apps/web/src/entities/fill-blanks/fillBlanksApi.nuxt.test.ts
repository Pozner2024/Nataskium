import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillBlanksApi } from './fillBlanksApi'
import { newFillBlanks } from './newFillBlanks'

const ID = '6f1c2a4e-8d3b-4f5a-9c7e-1b2d3e4f5a6b'
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'
const FILL_BLANKS = {
  id: ID,
  shareToken: SHARE_TOKEN,
  joinCode: '1234',
  title: 'Столицы',
  showAnswers: true,
  gradingScale: null,
  introTheme: 'nataskium-night' as const,
  group: 'geography',
  timer: { mode: 'none' as const },
  segments: ['Столица Франции — ', ', а Германии — ', '.'],
  blanks: ['Париж', 'Берлин'],
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:00:00.000Z',
}

type FetchCall = { url: string; init: RequestInit }
let calls: FetchCall[]

function respondWith(body: unknown): void {
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
  })
}

beforeEach(() => {
  calls = []
  respondWith(FILL_BLANKS)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fillBlanksApi', () => {
  it('create шлёт POST /api/fill-blanks с Bearer и телом, разбирает плоский ответ', async () => {
    const input = { ...newFillBlanks(), title: 'Столицы', group: 'geography', segments: FILL_BLANKS.segments, blanks: FILL_BLANKS.blanks }
    const response = await fillBlanksApi.create(input, 'qa-token')

    expect(calls[0]?.url).toBe('/api/fill-blanks')
    expect(calls[0]?.init.method).toBe('POST')
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe('Bearer qa-token')
    expect(calls[0]?.init.body).toBe(JSON.stringify(input))
    expect(response.blanks).toEqual(['Париж', 'Берлин'])
    expect(response.segments).toHaveLength(3)
  })

  it('update шлёт PATCH /api/fill-blanks/<id>', async () => {
    await fillBlanksApi.update(ID, newFillBlanks(), 'qa-token')

    expect(calls[0]?.url).toBe(`/api/fill-blanks/${ID}`)
    expect(calls[0]?.init.method).toBe('PATCH')
  })

  it('get экранирует id в пути', async () => {
    await fillBlanksApi.get('../auth/me', 'qa-token')

    expect(calls[0]?.url).toBe('/api/fill-blanks/..%2Fauth%2Fme')
    expect(calls[0]?.init.method).toBe('GET')
  })

  it('ответ не по схеме — ошибка, а не данные', async () => {
    respondWith({ ...FILL_BLANKS, segments: 'not-an-array' })

    await expect(fillBlanksApi.get(ID, 'qa-token')).rejects.toThrow()
  })

  it('remove шлёт DELETE и принимает 204', async () => {
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return Promise.resolve(new Response(null, { status: 204 }))
    })
    await fillBlanksApi.remove(ID, 'qa-token')

    expect(calls[0]?.url).toBe(`/api/fill-blanks/${ID}`)
    expect(calls[0]?.init.method).toBe('DELETE')
  })
})

describe('newFillBlanks', () => {
  it('один пустой сегмент, пустые пропуски и настройки по умолчанию', () => {
    const first = newFillBlanks()
    const second = newFillBlanks()

    expect(first.segments).toEqual([''])
    expect(first.blanks).toEqual([])
    expect(first.group).toBe('other')
    expect(first.showAnswers).toBe(true)
    expect(first.timer).toEqual({ mode: 'none' })
    expect(first.segments).not.toBe(second.segments)
    expect(first.blanks).not.toBe(second.blanks)
  })
})
