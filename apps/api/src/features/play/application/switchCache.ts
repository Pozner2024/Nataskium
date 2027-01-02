import type { ActivityKind } from '@nataskium/shared/schemas'
import {
  convertActivity,
  getCompatibleTemplates,
  type CompatibleTemplatesResult,
  type ConvertedActivity,
  type ParsedActivity,
} from '@nataskium/shared/template-switch'

const MAX_CACHE_ENTRIES = 500

class BoundedCache<V> {
  private readonly entries = new Map<string, V>()

  get(key: string): V | undefined {
    const value = this.entries.get(key)
    if (value === undefined) return undefined
    // Обновляем порядок (LRU)
    this.entries.delete(key)
    this.entries.set(key, value)
    return value
  }

  set(key: string, value: V): void {
    if (this.entries.has(key)) {
      this.entries.delete(key)
    } else if (this.entries.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.entries.keys().next().value
      if (oldestKey !== undefined) this.entries.delete(oldestKey)
    }
    this.entries.set(key, value)
  }
}

// seedKey обязателен: без него порядок менялся бы при каждом сохранении, и начатая игра проверилась бы неверно
export type SwitchCache = {
  getCompatible(cacheKey: string, source: ParsedActivity, seedKey: string): CompatibleTemplatesResult
  convert(cacheKey: string, source: ParsedActivity, targetType: ActivityKind, seedKey: string): ConvertedActivity | null
}

export function createSwitchCache() {
  const compatibleCache = new BoundedCache<CompatibleTemplatesResult>()
  const convertedCache = new BoundedCache<ConvertedActivity | null>()

  return {
    getCompatible(cacheKey: string, source: ParsedActivity, seedKey = cacheKey): CompatibleTemplatesResult {
      const cached = compatibleCache.get(cacheKey)
      if (cached !== undefined) return cached
      const computed = getCompatibleTemplates(source, seedKey)
      compatibleCache.set(cacheKey, computed)
      return computed
    },

    convert(cacheKey: string, source: ParsedActivity, targetType: ActivityKind, seedKey = cacheKey): ConvertedActivity | null {
      const convertedKey = `${cacheKey}:${targetType}`
      const cached = convertedCache.get(convertedKey)
      if (cached !== undefined) return cached
      const computed = convertActivity(source, targetType, seedKey)
      convertedCache.set(convertedKey, computed)
      return computed
    },
  }
}
