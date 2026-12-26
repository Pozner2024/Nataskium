import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NavigationGuard, RouteLocationNormalized } from 'vue-router'
import { onBeforeEditorLeave } from './onBeforeEditorLeave'

const { leave, update } = vi.hoisted(() => ({ leave: vi.fn(), update: vi.fn() }))
mockNuxtImport('onBeforeRouteLeave', () => leave)
mockNuxtImport('onBeforeRouteUpdate', () => update)

const route = (id: string) => ({ params: { id } }) as unknown as RouteLocationNormalized

describe('onBeforeEditorLeave', () => {
  const confirmLeave = vi.fn(() => false)

  beforeEach(() => {
    vi.clearAllMocks()
    onBeforeEditorLeave(confirmLeave)
  })

  function updateRoute(to: RouteLocationNormalized, from: RouteLocationNormalized) {
    const guard = update.mock.calls[0]![0] as (...args: Parameters<NavigationGuard>) => unknown
    return guard(to, from, vi.fn())
  }

  it('уход со страницы спрашивает подтверждение', () => {
    expect(leave).toHaveBeenCalledWith(confirmLeave)
  })

  it('переход к другому заданию того же типа спрашивает подтверждение', () => {
    const to = route('b')
    expect(updateRoute(to, route('a'))).toBe(false)
    expect(confirmLeave).toHaveBeenCalledWith(to)
  })

  it('смена параметров запроса у того же задания проходит без вопроса', () => {
    expect(updateRoute(route('a'), route('a'))).toBe(true)
    expect(confirmLeave).not.toHaveBeenCalled()
  })
})
