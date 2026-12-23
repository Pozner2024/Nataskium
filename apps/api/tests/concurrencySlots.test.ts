import { describe, expect, it } from 'vitest'
import { makeConcurrencySlots } from '../src/shared/utils'

describe('makeConcurrencySlots', () => {
  it('ограничивает общее число и число на ключ', () => {
    const slots = makeConcurrencySlots({ total: 2, perKey: 1 })
    expect(slots.tryAcquire('a')).not.toBeNull()
    expect(slots.tryAcquire('a')).toBeNull()
    expect(slots.tryAcquire('b')).not.toBeNull()
    expect(slots.tryAcquire('c')).toBeNull()
  })

  it('повторное освобождение не отдаёт чужой слот', () => {
    const slots = makeConcurrencySlots({ total: 1, perKey: 1 })
    const release = slots.tryAcquire('a')
    release?.()
    release?.()
    expect(slots.tryAcquire('b')).not.toBeNull()
    expect(slots.tryAcquire('c')).toBeNull()
  })
})
