import probabilityIntroUrl from './probability/sounds/intro.mp3?no-inline'
import probabilityLandingUrl from './probability/sounds/landing.mp3?no-inline'
import probabilitySelectUrl from './probability/sounds/select.mp3?no-inline'
import probabilityCorrectUrl from './probability/sounds/correct.mp3?no-inline'
import probabilityWrongUrl from './probability/sounds/wrong.mp3?no-inline'
import cityIntroUrl from './stereometry/sounds/intro.mp3?no-inline'
import paperUrl from './stereometry/sounds/paper.mp3?no-inline'
import tapUrl from './stereometry/sounds/tap.mp3?no-inline'
import ascentUrl from './stereometry/sounds/ascent.mp3?no-inline'
import cubeIntroUrl from './cube/intro.mp3?no-inline'
import { createCubeEntrance } from './cube/entrance'
import matrixIntroUrl from './matrix/flight-pulses.mp3?no-inline'
import matrixAssemblyUrl from './matrix/assembly.mp3?no-inline'
import matrixSelectUrl from './matrix/select.mp3?no-inline'
import matrixCorrectUrl from './matrix/correct.mp3?no-inline'
import matrixWrongUrl from './matrix/wrong.mp3?no-inline'
import { createMatrixEntrance } from './matrix/entrance'
import universeIntroUrl from './universe/intro.mp3?no-inline'
import { createStereometryEntrance, createStereometrySwap } from './stereometry/entrance'
import { findTheme, isProbabilityTheme } from './catalog'
import { createFadeEntrance } from './entrances/fadeEntrance'
import { createProbabilityEntrance } from './probability/entrance'
import { createSlideSwap } from './entrances/slideSwap'
import type { IntroEntrance, IntroSound, QuestionSwap } from './types'
import { createNataskiumEntrance } from './nataskium/entrance'
import { createNataskiumSound, createThemeSound } from './nataskium/sound'
import { createNataskiumSwap } from './nataskium/swap'

const PROBABILITY_ANSWER_CUES = {
  select: { url: probabilitySelectUrl, volume: 0.55 },
  correct: { url: probabilityCorrectUrl, volume: 0.7 },
  wrong: { url: probabilityWrongUrl, volume: 0.7 },
}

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
  if (reducedMotion || theme.key === 'universe') return createFadeEntrance()
  if (theme.key === 'cube') return createCubeEntrance(stage)
  if (theme.key === 'matrix') return createMatrixEntrance(sound)
  if (theme.key === 'stereometry') return createStereometryEntrance(stage, sound)
  if (isProbabilityTheme(theme.key)) return createProbabilityEntrance(stage, sound)
  return createNataskiumEntrance(stage, theme.tone, sound)
}

// Смена вопроса: у темы Nataskium своя (импульс по рамке со звуком), у остальных тем и без темы — перелистывание.
// При reduced motion — только проявление
export function createQuestionSwap(
  themeKey: string | null | undefined,
  reducedMotion: boolean,
  sound: IntroSound | null,
  scene?: { stage: HTMLElement; advance: (index?: number) => void },
): QuestionSwap {
  if (!themeKey || reducedMotion) return createSlideSwap(reducedMotion)
  const theme = findTheme(themeKey)
  if (theme.key === 'universe' || theme.key === 'matrix' || theme.key === 'cube') return createSlideSwap(true)
  if (theme.key === 'stereometry') {
    return scene ? createStereometrySwap(scene.stage, sound, scene.advance) : createSlideSwap(false)
  }
  return theme.kind === 'code' && !isProbabilityTheme(theme.key) ? createNataskiumSwap(theme.tone, sound) : createSlideSwap(false)
}

// Звуки темы кодом; у тем без своих звуков — null
export function createIntroSound(themeKey: string | null | undefined): IntroSound | null {
  if (findTheme(themeKey).kind !== 'code') return null
  if (themeKey === 'cube') return createNataskiumSound(cubeIntroUrl)
  if (themeKey === 'matrix') return createThemeSound({
    frame: { url: matrixAssemblyUrl, volume: 0.8 },
    select: { url: matrixSelectUrl, volume: 0.85 },
    correct: { url: matrixCorrectUrl, volume: 0.85 },
    wrong: { url: matrixWrongUrl, volume: 0.85 },
  }, matrixIntroUrl)
  if (themeKey === 'universe') return createNataskiumSound(universeIntroUrl)
  if (themeKey === 'stereometry') {
    return createThemeSound({
      select: { url: tapUrl, volume: 1 },
      paper: { url: paperUrl, volume: 1 },
      ascent: { url: ascentUrl, volume: 1 },
    }, cityIntroUrl)
  }
  return isProbabilityTheme(themeKey)
    ? createNataskiumSound(probabilityIntroUrl, probabilityLandingUrl, PROBABILITY_ANSWER_CUES)
    : createNataskiumSound()
}
