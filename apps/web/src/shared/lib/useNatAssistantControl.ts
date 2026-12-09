import { useState } from '#imports'

export function useNatAssistantControl() {
  const isOpen = useState('nat-assistant-open', () => false)
  const isLauncherHighlighted = useState('nat-assistant-launcher-highlight', () => false)

  function openAssistant() {
    isLauncherHighlighted.value = false
    isOpen.value = true
  }

  function highlightLauncher(active: boolean) {
    isLauncherHighlighted.value = active
  }

  return {
    isOpen,
    isLauncherHighlighted,
    openAssistant,
    highlightLauncher,
  }
}
