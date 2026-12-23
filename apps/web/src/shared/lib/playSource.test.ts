import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import * as apiModule from '../api'
import { isPlaySourceValid, playApiPath, playQuery, playRequest, type PlayAuthorize } from './playSource'

const TOKEN = 'abcdefghijklmnopqrstuv'
const MAX_NUMBER = 2_147_483_647

afterEach(() => {
  vi.restoreAllMocks()
})

describe('playApiPath', () => {
  it('ссылка учителя — /play/<token>', () => {
    expect(playApiPath({ kind: 'share', token: TOKEN })).toBe(`/play/${TOKEN}`)
  })

  it('библиотека — /library/play/<номер>', () => {
    expect(playApiPath({ kind: 'library', number: 12 })).toBe('/library/play/12')
  })

  it('токен экранируется: обход пути не выходит за /play', () => {
    expect(playApiPath({ kind: 'share', token: '../auth/me' })).toBe('/play/..%2Fauth%2Fme')
  })
})

describe('isPlaySourceValid', () => {
  it('null — не найдено', () => {
    expect(isPlaySourceValid(null)).toBe(false)
  })

  it('ссылка учителя проверяется схемой shareToken', () => {
    expect(isPlaySourceValid({ kind: 'share', token: TOKEN })).toBe(true)
    expect(isPlaySourceValid({ kind: 'share', token: 'short' })).toBe(false)
    expect(isPlaySourceValid({ kind: 'share', token: '../auth/me' })).toBe(false)
  })

  it('номер библиотеки — целое от 1 до максимума', () => {
    expect(isPlaySourceValid({ kind: 'library', number: 1 })).toBe(true)
    expect(isPlaySourceValid({ kind: 'library', number: MAX_NUMBER })).toBe(true)
    for (const number of [0, -1, 12.5, MAX_NUMBER + 1, Number.NaN]) {
      expect(isPlaySourceValid({ kind: 'library', number })).toBe(false)
    }
  })
})

describe('playQuery', () => {
  it('без template возвращает пустую строку', () => {
    expect(playQuery({ kind: 'share', token: TOKEN })).toBe('')
    expect(playQuery({ kind: 'library', number: 12 })).toBe('')
  })

  it('с template возвращает ?template=<kind>', () => {
    expect(playQuery({ kind: 'share', token: TOKEN, template: 'shortanswer' })).toBe('?template=shortanswer')
    expect(playQuery({ kind: 'library', number: 12, template: 'matching' })).toBe('?template=matching')
  })
})

describe('playRequest', () => {
  const schema = z.object({ ok: z.boolean() })

  it('library и share без authorize шлют запрос без accessToken', async () => {
    const spy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({ ok: true })

    await playRequest({ kind: 'library', number: 7, template: 'anagram' }, '/anagram/finish', schema, {
      method: 'POST',
      body: { a: 1 },
    })
    expect(spy).toHaveBeenLastCalledWith('/library/play/7/anagram/finish?template=anagram', schema, {
      method: 'POST',
      body: { a: 1 },
    })

    await playRequest({ kind: 'share', token: TOKEN }, '', schema)
    expect(spy).toHaveBeenLastCalledWith(`/play/${TOKEN}`, schema, {})
  })

  it('library с authorize тоже шлёт accessToken', async () => {
    const spy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({ ok: true })
    const authorize: PlayAuthorize = (run) => run('jwt-teacher')

    await playRequest({ kind: 'library', number: 7, template: 'matching', authorize }, '', schema)
    expect(spy).toHaveBeenCalledWith('/library/play/7?template=matching', schema, { accessToken: 'jwt-teacher' })
  })

  it('library: вход закончился — тот же запрос повторяется от гостя', async () => {
    const spy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({ ok: true })
    const authorize: PlayAuthorize = () => Promise.reject(new apiModule.ApiError(401))
    const options = { method: 'POST', body: { a: 1 } } as const

    await expect(playRequest({ kind: 'library', number: 7, template: 'anagram', authorize }, '/anagram/finish', schema, options)).resolves.toEqual({ ok: true })
    expect(spy).toHaveBeenCalledExactlyOnceWith('/library/play/7/anagram/finish?template=anagram', schema, options)
  })

  it('library: шаблон закрыт для гостя — 401, а не «не найдено»', async () => {
    vi.spyOn(apiModule, 'apiRequest').mockRejectedValue(new apiModule.ApiError(404))
    const authorize: PlayAuthorize = () => Promise.reject(new apiModule.ApiError(401))

    await expect(playRequest({ kind: 'library', number: 7, template: 'matching', authorize }, '', schema)).rejects.toMatchObject({ status: 401 })
    await expect(playRequest({ kind: 'library', number: 7, authorize }, '', schema)).rejects.toMatchObject({ status: 404 })
  })

  it.each([
    ['share, 401', { kind: 'share', token: TOKEN }, 401],
    ['library, 500', { kind: 'library', number: 7 }, 500],
  ] as const)('%s: от гостя не повторяется', async (_name, source, status) => {
    const spy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({ ok: true })
    const authorize: PlayAuthorize = () => Promise.reject(new apiModule.ApiError(status))

    await expect(playRequest({ ...source, authorize }, '', schema)).rejects.toMatchObject({ status })
    expect(spy).not.toHaveBeenCalled()
  })

  it('share с authorize пробрасывает accessToken и query-параметр template', async () => {
    const spy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({ ok: true })
    const onAuthorize = vi.fn()
    const authorize: PlayAuthorize = (run) => {
      onAuthorize()
      return run('jwt-owner')
    }

    const result = await playRequest(
      { kind: 'share', token: TOKEN, template: 'crossword', authorize },
      '/crossword/check',
      schema,
      { method: 'POST', body: { wordIndex: 0 } },
    )

    expect(result).toEqual({ ok: true })
    expect(onAuthorize).toHaveBeenCalledOnce()
    expect(spy).toHaveBeenCalledWith(`/play/${TOKEN}/crossword/check?template=crossword`, schema, {
      method: 'POST',
      body: { wordIndex: 0 },
      accessToken: 'jwt-owner',
    })
  })
})
