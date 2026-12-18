import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { Activity } from '@/entities/activity'
import { useAuthStore } from '@/features/auth'

export const useMyActivitiesStore = defineStore('my-activities', () => {
  const auth = useAuthStore()
  const activities = ref<Activity[]>([])
  const ownerId = ref<string | null>(null)
  const sessionVersion = ref<number | null>(null)
  const hasLoaded = ref(false)
  const generation = ref(0)

  watch(() => auth.loginVersion, clear, { flush: 'sync' })

  function isValidFor(currentOwnerId: string | null, currentSessionVersion: number): boolean {
    return (
      hasLoaded.value
      && currentOwnerId !== null
      && ownerId.value === currentOwnerId
      && sessionVersion.value === currentSessionVersion
    )
  }

  function invalidateLoad(): void {
    generation.value++
  }

  function startLoad(): number {
    invalidateLoad()
    return generation.value
  }

  function setActivities(
    items: Activity[],
    currentOwnerId: string | null,
    currentSessionVersion: number,
    expectedGeneration: number,
  ): boolean {
    if (generation.value !== expectedGeneration) return false
    activities.value = items
    ownerId.value = currentOwnerId
    sessionVersion.value = currentSessionVersion
    hasLoaded.value = currentOwnerId !== null
    return true
  }

  function removeById(id: string): void {
    generation.value++
    activities.value = activities.value.filter((item) => item.id !== id)
  }

  function setFolder(id: string, folderId: string | null): void {
    generation.value++
    activities.value = activities.value.map((item) => (item.id === id ? { ...item, folderId } : item))
  }

  function clearFolder(folderId: string): void {
    generation.value++
    activities.value = activities.value.map((item) => (item.folderId === folderId ? { ...item, folderId: null } : item))
  }

  function clear(): void {
    generation.value++
    activities.value = []
    ownerId.value = null
    sessionVersion.value = null
    hasLoaded.value = false
  }

  return { activities, isValidFor, startLoad, invalidateLoad, setActivities, removeById, setFolder, clearFolder, clear }
})
