import { isLocale } from '@nataskium/shared/locales'

export function stripLocalePrefix(path: string): string {
  const cleanPath = path.split(/[?#]/, 1)[0] ?? '/'
  const segments = cleanPath.split('/').filter(Boolean)
  const first = segments[0]
  if (first && isLocale(first)) {
    const rest = segments.slice(1).join('/')
    return rest ? `/${rest}` : '/'
  }
  return cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`
}

export function isHiddenAssistantRoute(path: string): boolean {
  const normalized = stripLocalePrefix(path)
  if (normalized === '/play' || normalized.startsWith('/play/')) return true
  if (normalized === '/intro-preview' || normalized === '/chalkboard-preview') return true
  if (normalized.startsWith('/library/quiz/')) return true
  return false
}
