import { readonly, onMounted } from 'vue'
import { useState } from '#imports'

const STORAGE_KEY = 'nataskium-editor-cheat-sheets'

export function useEditorCheatSheets() {
  const visible = useState<boolean>('editor-cheat-sheets-visible', () => true)
  const loaded = useState<boolean>('editor-cheat-sheets-loaded', () => false)

  onMounted(() => {
    if (loaded.value) return
    loaded.value = true
    try {
      visible.value = localStorage.getItem(STORAGE_KEY) !== 'hidden'
    } catch {
      // Keep the default if storage is unavailable.
    }
  })

  function setVisible(next: boolean): void {
    visible.value = next
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'visible' : 'hidden')
    } catch {
      // The preference still applies during this visit.
    }
  }

  return { visible: readonly(visible), setVisible }
}
