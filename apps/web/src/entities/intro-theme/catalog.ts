import { DEFAULT_INTRO_THEME_KEY, introThemeKeySchema } from '@nataskium/shared/schemas'
import type { IntroThemeEntry, IntroThemeKey } from './types'

// Каталог живёт в коде, а не загружается из хранилища: подмена файла дала бы чужие стили на странице детей (ADR 0015)
const INTRO_THEMES: Record<IntroThemeKey, Omit<IntroThemeEntry, 'key'>> = {
  'nataskium-night': { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.nataskiumNight', startScrim: false },
  'nataskium-day': { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.nataskiumDay', startScrim: false },
  'probability-light': { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.probabilityLight', startScrim: true },
  'probability-dark': { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.probabilityDark', startScrim: true },
  stereometry: { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.stereometry', startScrim: true },
  mechanics: { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.mechanics', startScrim: true },
  'nature-of-light': { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.natureOfLight', startScrim: true },
  cube: { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.cube', startScrim: false },
  matrix: { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.matrix', startScrim: false },
  'sands-of-time': { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.sandsOfTime', startScrim: false },
  crystallization: { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.crystallization', startScrim: false },
  universe: { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.universe', startScrim: false },
  'beyond-the-page': { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.beyondThePage', startScrim: false },
  // Кадры полёта пёстрые: и светлая бумага, и тёмные крыши
  butterfly: { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.butterfly', startScrim: true },
  'sunny-desk': { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.sunnyDesk', startScrim: true },
  blossom: { kind: 'code', tone: 'light', nameKey: 'play.intro.themes.blossom', startScrim: true },
  'knowledge-engine': { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.knowledgeEngine', startScrim: true },
  chalkboard: { kind: 'code', tone: 'dark', nameKey: 'play.intro.themes.chalkboard', startScrim: false },
}

// Неизвестный или пустой ключ (тема не выбрана, тему убрали из каталога) — тема по умолчанию
export function findTheme(key: unknown): IntroThemeEntry {
  const parsed = introThemeKeySchema.safeParse(key)
  const themeKey = parsed.success ? parsed.data : DEFAULT_INTRO_THEME_KEY
  return { key: themeKey, ...INTRO_THEMES[themeKey] }
}

export function isProbabilityTheme(key: string | null | undefined): boolean {
  return key === 'probability-light' || key === 'probability-dark'
}

export function isNataskiumTheme(key: string | null | undefined): boolean {
  const resolved = findTheme(key).key
  return resolved === 'nataskium-night' || resolved === 'nataskium-day'
}
