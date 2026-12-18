import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { FolderSummary } from './types'

export const useFoldersStore = defineStore('folders', () => {
  const folders = ref<FolderSummary[]>([])
  const activeFolderId = ref<string | null>(null)
  const ownerId = ref<string | null>(null)
  const ownerSessionVersion = ref<number | null>(null)
  const isLoaded = ref(false)
  const isCreateDialogOpen = ref(false)
  const draggingActivity = ref<{ id: string; folderId: string | null; type: string } | null>(null)
  const lastMoved = ref<{ activityId: string; folderId: string | null; seq: number } | null>(null)
  let moveSeq = 0

  function isValidFor(teacherId: string | null, sessionVersion: number): boolean {
    return isLoaded.value && teacherId !== null && ownerId.value === teacherId && ownerSessionVersion.value === sessionVersion
  }

  function setFolders(next: FolderSummary[], teacherId: string, sessionVersion: number) {
    folders.value = next
    ownerId.value = teacherId
    ownerSessionVersion.value = sessionVersion
    isLoaded.value = true
    if (activeFolderId.value !== null && !next.some((folder) => folder.id === activeFolderId.value)) {
      activeFolderId.value = null
    }
  }

  function addFolder(folder: FolderSummary) {
    folders.value = [...folders.value, folder]
  }

  function replaceFolder(updated: FolderSummary) {
    folders.value = folders.value.map((folder) => (folder.id === updated.id ? updated : folder))
  }

  function removeFolder(id: string) {
    folders.value = folders.value.filter((folder) => folder.id !== id)
    if (activeFolderId.value === id) activeFolderId.value = null
  }

  function selectFolder(id: string | null) {
    activeFolderId.value = id
  }

  function adjustQuizCount(folderId: string | null, delta: number) {
    if (folderId === null) return
    folders.value = folders.value.map((folder) =>
      folder.id === folderId ? { ...folder, quizCount: Math.max(0, folder.quizCount + delta) } : folder,
    )
  }

  function openCreateDialog() {
    isCreateDialogOpen.value = true
  }

  function startDragging(id: string, folderId: string | null, type: string) {
    draggingActivity.value = { id, folderId, type }
  }

  function stopDragging() {
    draggingActivity.value = null
  }

  function notifyMoved(activityId: string, folderId: string | null) {
    moveSeq += 1
    lastMoved.value = { activityId, folderId, seq: moveSeq }
  }

  function clear() {
    folders.value = []
    activeFolderId.value = null
    ownerId.value = null
    ownerSessionVersion.value = null
    isLoaded.value = false
    isCreateDialogOpen.value = false
    draggingActivity.value = null
    lastMoved.value = null
  }

  return {
    folders,
    activeFolderId,
    isLoaded,
    isCreateDialogOpen,
    draggingActivity,
    lastMoved,
    isValidFor,
    setFolders,
    addFolder,
    replaceFolder,
    removeFolder,
    selectFolder,
    adjustQuizCount,
    openCreateDialog,
    startDragging,
    stopDragging,
    notifyMoved,
    clear,
  }
})
