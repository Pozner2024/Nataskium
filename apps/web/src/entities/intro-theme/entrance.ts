import probabilityIntroUrl from './probability/sounds/intro.mp3?no-inline'
import probabilityLandingUrl from './probability/sounds/landing.mp3?no-inline'
import { findTheme, isProbabilityTheme } from './catalog'
import { createFadeEntrance } from './entrances/fadeEntrance'
import { createProbabilityEntrance } from './probability/entrance'
import { createSlideSwap } from './entrances/slideSwap'
import type { IntroEntrance, IntroSound, QuestionSwap } from './types'
import { createNataskiumEntrance } from './nataskium/entrance'
import { createNataskiumSound } from './nataskium/sound'
import { createNataskiumSwap } from './nataskium/swap'

// Вылет первого вопроса для темы. stage — корень проигрывателя: в нём рисуется сигнал над скримом.
// При reduced motion — плавное проявление без движения и без звука. null — у темы нет своего вылета
// (общий вылет тем-роликов появится вместе с первым роликом, ADR 0015)
export function createIntroEntrance(
  themeKey: string | null | undefined,
  stage: HTMLElement,
  reducedMotion: boolean,
  sound: IntroSound | null,
): IntroEntrance | null {
  const theme = findTheme(themeKey)
  if (theme.kind !== 'code') return null
  if (reducedMotion) return createFadeEntrance()
  if (isProbabilityTheme(theme.key)) return createProbabilityEntrance(stage, sound)
  return createNataskiumEntrance(stage, theme.tone, sound)
}

// Смена вопроса: у темы Nataskium своя (импульс по рамке со звуком), у остальных тем и без темы — перелистывание.
// При reduced motion — только проявление
export function createQuestionSwap(themeKey: string | null | undefined, reducedMotion: boolean, sound: IntroSound | null): QuestionSwap {
  if (!themeKey || reducedMotion) return createSlideSwap(reducedMotion)
  const theme = findTheme(themeKey)
  return theme.kind === 'code' && !isProbabilityTheme(theme.key) ? createNataskiumSwap(theme.tone, sound) : createSlideSwap(false)
}

// Звуки темы кодом; у тем без своих звуков — null
export function createIntroSound(themeKey: string | null | undefined): IntroSound | null {
  if (findTheme(themeKey).kind !== 'code') return null
  return isProbabilityTheme(themeKey)
    ? createNataskiumSound(probabilityIntroUrl, probabilityLandingUrl)
    : createNataskiumSound()
}
