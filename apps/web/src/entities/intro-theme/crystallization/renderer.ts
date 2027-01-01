// Режиссура: что в кадре в каждый момент интро. Часов здесь нет — время приходит снаружи
import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'
import aroundUrl from './around.webp'
import plateUrl from './plate.webp'
import { cameraAt } from './camera'
import type { Crystal } from './crystals'
import { createStage, DROP_AT, type Frame, type Quality, type Stage } from './stage'
import { DROP, EVAPORATION, LAPSE, smooth, THROUGH } from './timing'

export { DURATION, HANDOFF_SECONDS } from './timing'

const MOBILE_WIDTH = 600
const LOW_CORE_COUNT = 4
const WEAK_CORE_COUNT = 2
const PIXELS = { desktop: 1_300_000, mobile: 600_000, weak: 350_000 }
const QUALITY: Record<Tier, Quality> = {
  desktop: { octaves: 4, taps: 14, copies: 6, isLight: false },
  mobile: { octaves: 3, taps: 10, copies: 2, isLight: true },
  weak: { octaves: 2, taps: 8, copies: 1, isLight: true },
}
const MAX_PIXEL_RATIO = 2
const SCALE_STEP = 0.77
// Меньше — и грани расплываются
const LOWEST_SCALE = 0.6
// В этом кадре работают все шейдеры: видеокарта дособерёт их до старта, а не посреди интро
const WARM_UP_SECONDS = 4
// Время пробного кадра: дольше первого — сразу меньше пикселей, дольше второго — интро шло бы рывками
const SMOOTH_FRAME_MS = 28
const HOPELESS_FRAME_MS = 250
const TINY_SCALE = 0.15
// Крошечный кадр видеокарта рисует за считаные миллисекунды; без неё — от 50
const HOPELESS_TINY_MS = 45
const LEVEL = { full: 2.2, dry: 0.42 }
const PIPETTE_HEIGHT = 5.6
const DROP_BELOW_PIPETTE = 0.5
const GRAVITY = (2 * (PIPETTE_HEIGHT - LEVEL.full - DROP_BELOW_PIPETTE)) / (DROP.impact - DROP.release) ** 2

type Tier = keyof typeof PIXELS
export type Pictures = { plate: HTMLImageElement; around: HTMLImageElement }

// Слабое устройство сразу получает облегчённую сцену. width — меньшая сторона окна: телефон на боку остаётся телефоном
export function pickTier(width: number, cores: number, memory = 8): Tier {
  if (cores <= WEAK_CORE_COUNT || memory <= 2) return 'weak'
  return width < MOBILE_WIDTH || cores <= LOW_CORE_COUNT ? 'mobile' : 'desktop'
}

export function deviceTier(width: number): Tier {
  return pickTier(width, navigator.hardwareConcurrency || LOW_CORE_COUNT, (navigator as Navigator & { deviceMemory?: number }).deviceMemory)
}

const breathe = () => new Promise((resolve) => setTimeout(resolve))

async function load(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

// Загружается, пока открыт стартовый экран
export async function loadPictures(): Promise<Pictures> {
  const [plate, around] = await Promise.all([load(plateUrl), load(aroundUrl)])
  return { plate, around }
}

export function frameAt(seconds: number, aspect: number, hero: Crystal): Frame {
  const fallen = Math.max(0, seconds - DROP.release)
  const after = Math.max(0, seconds - DROP.impact)
  const lapse = smooth(LAPSE.from, LAPSE.until, seconds)
  return {
    seconds,
    camera: cameraAt(seconds, aspect, hero),
    level: LEVEL.full + (LEVEL.dry - LEVEL.full) * smooth(EVAPORATION.from, EVAPORATION.until, seconds),
    shift: 0.55 * lapse,
    flash: 0.92 + 0.1 * Math.sin(lapse * Math.PI * 3) * (1 - smooth(5, 5.6, seconds)),
    ripple: [DROP_AT[0], DROP_AT[1], after, after > 0 ? 0.34 * Math.exp(-after * 2.6) * (1 - smooth(DROP.calm - 0.3, DROP.calm, seconds)) : 0],
    drop: { height: PIPETTE_HEIGHT - DROP_BELOW_PIPETTE - (GRAVITY * fallen * fallen) / 2, visible: seconds < DROP.impact },
    pipette: PIPETTE_HEIGHT + 9 * smooth(0.95, 1.8, seconds),
    beyond: smooth(THROUGH.from, THROUGH.until, seconds),
  }
}

// null — видеокарта не умеет дробные форматы: без них кристаллы рисуются с зубцами, лучше сразу начать задание
export async function createRenderer(canvas: HTMLCanvasElement, { plate, around }: Pictures, tier: Tier, signal: AbortSignal) {
  const gl = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return null
  // Потеря контекста отдаёт всю его видеопамять сразу, не дожидаясь сборщика мусора
  const dispose = () => gl.getExtension('WEBGL_lose_context')?.loseContext()
  if (isSoftware(gl) || (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))) {
    dispose()
    return null
  }
  const actualTier: Tier = isWeakGraphics(gl) ? 'weak' : tier
  let stage: Stage
  try {
    stage = await createStage(gl, plate, around, QUALITY[actualTier], signal)
  } catch (error) {
    dispose()
    throw error
  }
  let scale = 1
  let isStale = true
  let fitted = ''

  function fit() {
    isStale = false
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO, Math.sqrt(PIXELS[actualTier] / (width * height))) * scale
    const [w, h] = [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))]
    if (fitted === `${w}×${h}`) return
    fitted = `${w}×${h}`
    canvas.width = w
    canvas.height = h
    stage.resize(w, h)
  }

  function draw(seconds: number) {
    if (isStale) fit()
    stage.render(frameAt(seconds, canvas.width / canvas.height, stage.hero))
  }

  // Устройство не успевает: меньше пикселей, темп прежний. false — уменьшать дальше некуда
  function reduceQuality(): boolean {
    if (scale <= LOWEST_SCALE) return false
    scale = Math.max(LOWEST_SCALE, scale * SCALE_STEP)
    isStale = true
    return true
  }

  // Чтение пикселя ждёт, пока видеокарта закончит кадр
  function measure(): number {
    const started = performance.now()
    draw(WARM_UP_SECONDS)
    gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, new Uint8Array(4))
    return performance.now() - started
  }

  return {
    tier: actualTier,
    draw,
    // Крошечный кадр собирает шейдеры, два таких же отсеивают безнадёжные устройства, полный показывает скорость.
    // Между кадрами страница успевает ответить на «Пропустить». false — задание лучше начать без интро
    async warmUp(): Promise<boolean> {
      scale = TINY_SCALE
      isStale = true
      measure()
      await breathe()
      if (signal.aborted || Math.min(measure(), measure()) > HOPELESS_TINY_MS) return false
      await breathe()
      if (signal.aborted) return false
      scale = 1
      isStale = true
      let milliseconds = measure()
      await breathe()
      if (signal.aborted || milliseconds > HOPELESS_FRAME_MS) return false
      while (milliseconds > SMOOTH_FRAME_MS && reduceQuality()) milliseconds *= SCALE_STEP ** 2
      return true
    },
    // Смена размера стирает холст, поэтому она ждёт отрисовки: иначе на экране мелькает чёрный кадр
    resize() {
      isStale = true
    },
    reduceQuality,
    dispose,
  }
}
