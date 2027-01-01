import probabilityIntroUrl from './probability/sounds/intro.mp3?no-inline'
import probabilityLandingUrl from './probability/sounds/landing.mp3?no-inline'
import probabilitySelectUrl from './probability/sounds/select.mp3?no-inline'
import probabilityCorrectUrl from './probability/sounds/correct.mp3?no-inline'
import probabilityWrongUrl from './probability/sounds/wrong.mp3?no-inline'
import cityIntroUrl from './stereometry/sounds/intro.mp3?no-inline'
import paperUrl from './stereometry/sounds/paper.mp3?no-inline'
import tapUrl from './stereometry/sounds/tap.mp3?no-inline'
import ascentUrl from './stereometry/sounds/ascent.mp3?no-inline'
import mechanicsRollUrl from './mechanics/sounds/roll.mp3?no-inline'
import mechanicsLeverUrl from './mechanics/sounds/lever.mp3?no-inline'
import mechanicsStrikeUrl from './mechanics/sounds/strike.mp3?no-inline'
import mechanicsSwitchUrl from './mechanics/sounds/switch.mp3?no-inline'
import mechanicsCardUrl from './mechanics/sounds/card.mp3?no-inline'
import mechanicsSelectUrl from './mechanics/sounds/select.mp3?no-inline'
import mechanicsCorrectUrl from './mechanics/sounds/correct.mp3?no-inline'
import mechanicsWrongUrl from './mechanics/sounds/wrong.mp3?no-inline'
import { createMechanicsEntrance, createMechanicsSwap } from './mechanics/entrance'
import lightBeamUrl from './nature-of-light/sounds/beam.mp3?no-inline'
import lightMirrorUrl from './nature-of-light/sounds/mirror.mp3?no-inline'
import lightPrismUrl from './nature-of-light/sounds/prism.mp3?no-inline'
import lightSpectrumUrl from './nature-of-light/sounds/spectrum.mp3?no-inline'
import lightMergeUrl from './nature-of-light/sounds/merge.mp3?no-inline'
import lightBloomUrl from './nature-of-light/sounds/bloom.mp3?no-inline'
import lightForwardUrl from './nature-of-light/sounds/swap-forward.mp3?no-inline'
import lightBackUrl from './nature-of-light/sounds/swap-back.mp3?no-inline'
import lightSelectUrl from './nature-of-light/sounds/select.mp3?no-inline'
import answerDotUrl from './nataskium/sounds/dot.mp3?no-inline'
import answerWrongUrl from './nataskium/sounds/wrong.mp3?no-inline'
import { createNatureOfLightSwap } from './nature-of-light/entrance'
import beyondThePageIntroUrl from './beyond-the-page/sounds/intro.mp3?no-inline'
import beyondThePageSelectUrl from './beyond-the-page/sounds/select.mp3?no-inline'
import butterflyIntroUrl from './butterfly/intro.mp3?no-inline'
import butterflyLaunchUrl from './butterfly/launch.mp3?no-inline'
import cubeIntroUrl from './cube/intro.mp3?no-inline'
import cubeSelectUrl from './cube/select.mp3?no-inline'
import { createCubeEntrance } from './cube/entrance'
import sandsIntroUrl from './sands-of-time/intro.mp3?no-inline'
import sandRustleUrl from './sands-of-time/select-rustle.mp3?no-inline'
import blossomIntroUrl from './blossom/intro.mp3?no-inline'
import blossomSelectUrl from './blossom/select.mp3?no-inline'
import sunnyDeskIntroUrl from './sunny-desk/intro.mp3?no-inline'
import sunnyDeskSelectUrl from './sunny-desk/select.mp3?no-inline'
import knowledgeEngineIntroUrl from './knowledge-engine/intro.mp3?no-inline'
import knowledgeEngineSelectUrl from './knowledge-engine/select.mp3?no-inline'
import chalkboardIntroUrl from './chalkboard/intro.mp3?no-inline'
import chalkboardSelectUrl from './chalkboard/select.mp3?no-inline'
import { createSandsOfTimeEntrance } from './sands-of-time/entrance'
import crystalIntroUrl from './crystallization/intro.mp3?no-inline'
import crystalSelectUrl from './crystallization/select.mp3?no-inline'
import { createCrystallizationEntrance } from './crystallization/entrance'
import matrixIntroUrl from './matrix/flight-pulses.mp3?no-inline'
import matrixAssemblyUrl from './matrix/assembly.mp3?no-inline'
import matrixSelectUrl from './matrix/select.mp3?no-inline'
import matrixCorrectUrl from './matrix/correct.mp3?no-inline'
import matrixWrongUrl from './matrix/wrong.mp3?no-inline'
import { createMatrixEntrance } from './matrix/entrance'
import universeIntroUrl from './universe/intro.mp3?no-inline'
import universeSelectUrl from './universe/select.mp3?no-inline'
import { createStereometryEntrance, createStereometrySwap } from './stereometry/entrance'
import { findTheme, isProbabilityTheme } from './catalog'
import { createFadeEntrance } from './entrances/fadeEntrance'
import { createProbabilityEntrance } from './probability/entrance'
import { createTimedEntrance } from './entrances/timedEntrance'
import { createSlideSwap } from './entrances/slideSwap'
import type { IntroEntrance, IntroSound, QuestionSwap } from './types'
import { createNataskiumEntrance } from './nataskium/entrance'
import { createNataskiumSound, createThemeSound } from './nataskium/sound'
import type { SynthesisSource } from './synthesis/createSynthesis'
import { createNataskiumSwap } from './nataskium/swap'

const PROBABILITY_CUES = {
  probabilityLanding: { url: probabilityLandingUrl, volume: 0.23 },
  select: { url: probabilitySelectUrl, volume: 0.55 },
  correct: { url: probabilityCorrectUrl, volume: 0.7 },
  wrong: { url: probabilityWrongUrl, volume: 0.7 },
}

const MECHANICS_CUES = {
  mechanicsRoll: { url: mechanicsRollUrl, volume: 0.5 },
  mechanicsLever: { url: mechanicsLeverUrl, volume: 0.55 },
  mechanicsStrike: { url: mechanicsStrikeUrl, volume: 0.6 },
  mechanicsSwitch: { url: mechanicsSwitchUrl, volume: 0.45 },
  mechanicsCard: { url: mechanicsCardUrl, volume: 0.4 },
  // Смена вопроса звучит часто, поэтому заметно тише интро
  mechanicsRelease: { url: mechanicsSwitchUrl, volume: 0.1 },
  mechanicsStrikeSoft: { url: mechanicsStrikeUrl, volume: 0.2 },
  mechanicsCatch: { url: mechanicsSwitchUrl, volume: 0.14 },
  select: { url: mechanicsSelectUrl, volume: 0.4 },
  correct: { url: mechanicsCorrectUrl, volume: 0.45 },
  wrong: { url: mechanicsWrongUrl, volume: 0.45 },
}

const MECHANICS_SYNTHESIS: SynthesisSource = {
  createWorker: () => new Worker(new URL('./mechanics/sounds/sounds.worker.ts', import.meta.url), { type: 'module' }),
  urls: {
    roll: mechanicsRollUrl,
    lever: mechanicsLeverUrl,
    strike: mechanicsStrikeUrl,
    switch: mechanicsSwitchUrl,
    card: mechanicsCardUrl,
    select: mechanicsSelectUrl,
    correct: mechanicsCorrectUrl,
    wrong: mechanicsWrongUrl,
  },
}

// Громкость заложена в самих файлах: разница между ними подобрана на слух в прототипе
const NATURE_OF_LIGHT_CUES = {
  lightBeam: { url: lightBeamUrl, volume: 1 },
  lightMirror: { url: lightMirrorUrl, volume: 1 },
  lightPrism: { url: lightPrismUrl, volume: 1 },
  lightSpectrum: { url: lightSpectrumUrl, volume: 1 },
  lightMerge: { url: lightMergeUrl, volume: 1 },
  lightBloom: { url: lightBloomUrl, volume: 1 },
  lightForward: { url: lightForwardUrl, volume: 1 },
  lightBack: { url: lightBackUrl, volume: 1 },
  select: { url: lightSelectUrl, volume: 0.4 },
  correct: { url: answerDotUrl, volume: 0.6 },
  wrong: { url: answerWrongUrl, volume: 0.5 },
}
const NATURE_OF_LIGHT_SYNTHESIS: SynthesisSource = {
  createWorker: () => new Worker(new URL('./nature-of-light/sounds/sounds.worker.ts', import.meta.url), { type: 'module' }),
  urls: {
    beam: lightBeamUrl,
    mirror: lightMirrorUrl,
    prism: lightPrismUrl,
    spectrum: lightSpectrumUrl,
    merge: lightMergeUrl,
    bloom: lightBloomUrl,
    select: lightSelectUrl,
    'swap-forward': lightForwardUrl,
    'swap-back': lightBackUrl,
  },
}
const SANDS_OF_TIME_CUES = {
  select: { url: sandRustleUrl, volume: 0.45 },
  correct: { url: answerDotUrl, volume: 0.5 },
  wrong: { url: answerWrongUrl, volume: 0.4 },
}
const CRYSTALLIZATION_CUES = {
  select: { url: crystalSelectUrl, volume: 0.35 },
  correct: { url: answerDotUrl, volume: 0.5 },
  wrong: { url: answerWrongUrl, volume: 0.4 },
}
const CRYSTALLIZATION_SYNTHESIS: SynthesisSource = {
  createWorker: () => new Worker(new URL('./crystallization/sounds.worker.ts', import.meta.url), { type: 'module' }),
  urls: { select: crystalSelectUrl, intro: crystalIntroUrl },
}
const SUNNY_DESK_SYNTHESIS: SynthesisSource = {
  createWorker: () => new Worker(new URL('./sunny-desk/sounds.worker.ts', import.meta.url), { type: 'module' }),
  urls: { intro: sunnyDeskIntroUrl },
}
const BLOSSOM_SYNTHESIS: SynthesisSource = {
  createWorker: () => new Worker(new URL('./blossom/sounds.worker.ts', import.meta.url), { type: 'module' }),
  urls: { select: blossomSelectUrl, intro: blossomIntroUrl },
}
const NATURE_OF_LIGHT_CARD_MS = 450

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
  if (theme.key === 'sands-of-time') return createSandsOfTimeEntrance(stage)
  if (theme.key === 'beyond-the-page') return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.beyond-the-page-scene')?.dataset.beyondThePageEnd || 0))
  if (theme.key === 'butterfly') return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.butterfly-scene__canvas')?.dataset.butterflyEnd || 0))
  if (theme.key === 'sunny-desk') return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.sunny-desk-scene')?.dataset.sunnyDeskEnd || 0))
  if (theme.key === 'blossom') return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.blossom-scene')?.dataset.blossomEnd || 0))
  if (theme.key === 'knowledge-engine') return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.knowledge-engine-scene')?.dataset.knowledgeEngineEnd || 0))
  if (theme.key === 'chalkboard') return createTimedEntrance(() => Number(stage.querySelector<HTMLElement>('.chalkboard-scene')?.dataset.chalkboardEnd || 0))
  if (theme.key === 'crystallization') return createCrystallizationEntrance(stage)
  if (theme.key === 'matrix') return createMatrixEntrance(sound)
  if (theme.key === 'mechanics') return createMechanicsEntrance(sound)
  if (theme.key === 'stereometry') return createStereometryEntrance(stage, sound)
  if (isProbabilityTheme(theme.key)) return createProbabilityEntrance(stage, sound)
  if (theme.key === 'nature-of-light') return createFadeEntrance(NATURE_OF_LIGHT_CARD_MS)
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
  if (theme.key === 'universe' || theme.key === 'matrix' || theme.key === 'cube' || theme.key === 'sands-of-time' || theme.key === 'crystallization' || theme.key === 'beyond-the-page' || theme.key === 'butterfly' || theme.key === 'sunny-desk' || theme.key === 'blossom' || theme.key === 'knowledge-engine' || theme.key === 'chalkboard') return createSlideSwap(true)
  if (theme.key === 'stereometry') {
    return scene ? createStereometrySwap(scene.stage, sound, scene.advance) : createSlideSwap(false)
  }
  if (theme.key === 'mechanics') return scene ? createMechanicsSwap(scene.advance) : createSlideSwap(false)
  if (theme.key === 'nature-of-light') return scene ? createNatureOfLightSwap(scene.advance) : createSlideSwap(false)
  return theme.kind === 'code' && !isProbabilityTheme(theme.key) ? createNataskiumSwap(theme.tone, sound) : createSlideSwap(false)
}

// Звуки темы кодом; у тем без своих звуков — null
export function createIntroSound(themeKey: string | null | undefined): IntroSound | null {
  if (findTheme(themeKey).kind !== 'code') return null
  if (themeKey === 'mechanics') return createThemeSound(MECHANICS_CUES, undefined, MECHANICS_SYNTHESIS)
  if (themeKey === 'nature-of-light') return createThemeSound(NATURE_OF_LIGHT_CUES, undefined, NATURE_OF_LIGHT_SYNTHESIS)
  if (themeKey === 'sands-of-time') return createThemeSound(SANDS_OF_TIME_CUES, sandsIntroUrl)
  if (themeKey === 'crystallization') return createThemeSound(CRYSTALLIZATION_CUES, crystalIntroUrl, CRYSTALLIZATION_SYNTHESIS)
  if (themeKey === 'beyond-the-page') return createThemeSound({
    select: { url: beyondThePageSelectUrl, volume: 0.4 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, beyondThePageIntroUrl)
  // Выбор ответа — тот же шелест страницы: обе темы о бумажной книге
  if (themeKey === 'butterfly') return createThemeSound({
    select: { url: beyondThePageSelectUrl, volume: 0.3 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
    butterflyLaunch: { url: butterflyLaunchUrl, volume: 1 },
  }, butterflyIntroUrl)
  if (themeKey === 'chalkboard') return createThemeSound({
    select: { url: chalkboardSelectUrl, volume: 0.65 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, chalkboardIntroUrl)
  if (themeKey === 'knowledge-engine') return createThemeSound({
    select: { url: knowledgeEngineSelectUrl, volume: 0.72 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, knowledgeEngineIntroUrl)
  if (themeKey === 'sunny-desk') return createThemeSound({
    select: { url: sunnyDeskSelectUrl, volume: 0.4 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, sunnyDeskIntroUrl, SUNNY_DESK_SYNTHESIS)
  if (themeKey === 'blossom') return createThemeSound({
    select: { url: blossomSelectUrl, volume: 0.4 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, blossomIntroUrl, BLOSSOM_SYNTHESIS)
  if (themeKey === 'cube') return createThemeSound({
    select: { url: cubeSelectUrl, volume: 0.4 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, cubeIntroUrl)
  if (themeKey === 'matrix') return createThemeSound({
    frame: { url: matrixAssemblyUrl, volume: 0.8 },
    select: { url: matrixSelectUrl, volume: 0.85 },
    correct: { url: matrixCorrectUrl, volume: 0.85 },
    wrong: { url: matrixWrongUrl, volume: 0.85 },
  }, matrixIntroUrl)
  if (themeKey === 'universe') return createThemeSound({
    select: { url: universeSelectUrl, volume: 0.4 },
    correct: { url: answerDotUrl, volume: 0.6 },
    wrong: { url: answerWrongUrl, volume: 0.5 },
  }, universeIntroUrl)
  if (themeKey === 'stereometry') {
    return createThemeSound({
      select: { url: tapUrl, volume: 1 },
      paper: { url: paperUrl, volume: 1 },
      ascent: { url: ascentUrl, volume: 1 },
    }, cityIntroUrl)
  }
  return isProbabilityTheme(themeKey)
    ? createThemeSound(PROBABILITY_CUES, probabilityIntroUrl)
    : createNataskiumSound()
}
