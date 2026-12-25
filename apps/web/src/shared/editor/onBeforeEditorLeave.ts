import type { RouteLocationNormalized } from 'vue-router'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from '#imports'

export function onBeforeEditorLeave(confirmLeave: (to: RouteLocationNormalized) => boolean | Promise<boolean>): void {
  onBeforeRouteLeave(confirmLeave)
  // При смене задания того же типа Vue Router обновляет маршрут, а Nuxt пересоздаёт редактор по id.
  onBeforeRouteUpdate((to, from) => {
    if (to.params.id === from.params.id) return true
    return confirmLeave(to)
  })
}
