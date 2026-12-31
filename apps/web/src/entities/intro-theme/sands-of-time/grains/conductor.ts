// Показ интро: темп по часам, а не по числу кадров; устройство не успевает — картинка становится легче
import { QUALITY, type Tier } from './prepare'
import type { createStage } from './stage'

type Stage = NonNullable<ReturnType<typeof createStage>>

const MAX_PIXEL_RATIO = 2
const WEAK_FPS = 30
const FULL_FPS = 60
// Ниже — устройство не успевает. Ровные 30 кадров бывают и сами, в режиме энергосбережения
const SLOW_FPS: Record<Tier, number> = { desktop: 27, mobile: 24, weak: 22 }
const SLOW_SAMPLES = 2
const SAMPLE_MS = 500
const STEP_DOWN = 0.75
const LOWEST_SHARE = 0.3
const LOWEST_SCALE = 0.5
// В кадре и часы, и песок: заняты все шейдеры, кроме дыма
const FIRST_SAND_SECONDS = 1

export function createConductor(canvas: HTMLCanvasElement, stage: Stage, tier: Tier) {
  const { pixels, sandWidth } = QUALITY[tier]
  let share = 1
  let scale = 1
  let isStale = true
  let frame = 0
  let size = ''

  function fit() {
    isStale = false
    const [width, height] = [Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight)]
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO, Math.sqrt(pixels / (width * height))) * scale
    const [w, h] = [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))]
    const sand = Math.max(1, Math.round(Math.min(w, sandWidth * scale)))
    if (size === `${w} ${h} ${sand}`) return
    size = `${w} ${h} ${sand}`
    stage.resize(w, h, sand)
  }

  // Смена размера стирает холст, поэтому она ждёт отрисовки: иначе мелькнёт чёрный кадр
  function draw(seconds: number) {
    if (isStale) fit()
    stage.render(seconds, share)
  }

  // Первый песок видеокарта готовит дольше кадра: пусть сделает это под обложкой, а не посреди интро
  function rehearse() {
    draw(FIRST_SAND_SECONDS)
    stage.wait()
    draw(0)
  }

  function lighten() {
    share = Math.max(LOWEST_SHARE, share * STEP_DOWN)
    scale = Math.max(LOWEST_SCALE, scale * STEP_DOWN)
    isStale = true
  }

  function run(duration: number, onTick: (seconds: number) => void, onEnd: () => void) {
    const interval = 1000 / (tier === 'weak' ? WEAK_FPS : FULL_FPS)
    const started = performance.now()
    let last = started - interval
    let sampleStart = started
    let sampleFrames = 0
    let slowSamples = 0

    function tick(now: number) {
      const seconds = Math.max(0, now - started) / 1000
      if (seconds >= duration) return onEnd()
      onTick(seconds)
      if (now - last >= interval - 1) {
        last = Math.max(last + interval, now - interval)
        try {
          draw(seconds)
        } catch {
          return onEnd()
        }
        sampleFrames++
      }
      if (now - sampleStart >= SAMPLE_MS) {
        slowSamples = (sampleFrames * 1000) / (now - sampleStart) < SLOW_FPS[tier] ? slowSamples + 1 : 0
        if (slowSamples >= SLOW_SAMPLES) {
          slowSamples = 0
          lighten()
        }
        sampleStart = now
        sampleFrames = 0
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return started
  }

  return {
    rehearse,
    run,
    resize: () => { isStale = true },
    stop: () => cancelAnimationFrame(frame),
    quality: () => ({ share, scale }),
  }
}
