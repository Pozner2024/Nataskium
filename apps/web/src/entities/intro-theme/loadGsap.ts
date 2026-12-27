import type { gsap as Gsap } from 'gsap'
import { withTimeout } from './withTimeout'

let pending: Promise<typeof Gsap> | null = null

async function importGsap(): Promise<typeof Gsap> {
  const module = await import('gsap')
  return module.gsap
}

// Единственное место импорта GSAP: отдельный чанк, грузится только в браузере и только для темы кодом.
// Сервер интро не рисует, темам-роликам библиотека не нужна (ADR 0015).
// Неудачная загрузка не запоминается: следующий вызов пробует снова
export function loadGsap(): Promise<typeof Gsap> {
  if (import.meta.server) throw new Error('GSAP loads only in the browser')
  pending ??= withTimeout(importGsap()).catch((error: unknown) => {
    pending = null
    throw error
  })
  return pending
}
