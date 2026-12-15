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

export type SwitchCache = {
  getCompatible(seedKey: string, source: ParsedActivity): CompatibleTemplatesResult
  convert(seedKey: string, source: ParsedActivity, targetType: ActivityKind): ConvertedActivity | null
}

export function createSwitchCache(): SwitchCache {
  const compatibleCache = new BoundedCache<CompatibleTemplatesResult>()
  const convertedCache = new BoundedCache<ConvertedActivity | null>()

  return {
    getCompatible(seedKey, source) {
      const cached = compatibleCache.get(seedKey)
      if (cached !== undefined) return cached
      const computed = getCompatibleTemplates(source, seedKey)
      compatibleCache.set(seedKey, computed)
      return computed
    },

    convert(seedKey, source, targetType) {
      const cacheKey = `${seedKey}:${targetType}`
      const cached = convertedCache.get(cacheKey)
      if (cached !== undefined) return cached
      const computed = convertActivity(source, targetType, seedKey)
      convertedCache.set(cacheKey, computed)
      return computed
    },
  }
}
