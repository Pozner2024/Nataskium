import type { ParsedActivity } from '@nataskium/shared/template-switch'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSwitchCache } from '../src/features/play'

const { convertActivity, getCompatibleTemplates } = vi.hoisted(() => ({ convertActivity: vi.fn(), getCompatibleTemplates: vi.fn() }))
vi.mock('@nataskium/shared/template-switch', async (original) => ({
  ...(await original<typeof import('@nataskium/shared/template-switch')>()),
  convertActivity,
  getCompatibleTemplates,
}))

const CACHE_SIZE = 500
const source = {} as ParsedActivity

beforeEach(() => {
  convertActivity.mockReset().mockImplementation((_source, type, key) => ({ type, key }))
  getCompatibleTemplates.mockReset().mockImplementation((_source, key) => ({ key }))
})

describe('кэш смены шаблона', () => {
  it('одно и то же задание переводится в формат один раз, в другой формат — отдельно', () => {
    const cache = createSwitchCache()
    const first = cache.convert('a', source, 'matching')
    expect(cache.convert('a', source, 'matching')).toBe(first)
    cache.convert('a', source, 'anagram')
    cache.convert('b', source, 'matching')
    expect(convertActivity).toHaveBeenCalledTimes(3)
  })

  it('«перевести нельзя» тоже запоминается', () => {
    convertActivity.mockReturnValue(null)
    const cache = createSwitchCache()
    expect(cache.convert('a', source, 'matching')).toBeNull()
    expect(cache.convert('a', source, 'matching')).toBeNull()
    expect(convertActivity).toHaveBeenCalledTimes(1)
  })

  it('при переполнении уходит то, чем дольше всего не пользовались', () => {
    const cache = createSwitchCache()
    for (let i = 0; i < CACHE_SIZE; i++) cache.getCompatible(String(i), source)
    cache.getCompatible('0', source)
    cache.getCompatible('новое', source)
    getCompatibleTemplates.mockClear()

    cache.getCompatible('0', source)
    expect(getCompatibleTemplates).not.toHaveBeenCalled()
    cache.getCompatible('1', source)
    expect(getCompatibleTemplates).toHaveBeenCalledOnce()
  })
})
