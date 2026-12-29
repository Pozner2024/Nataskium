// Показ интро: темп по часам, а не по числу кадров; устройство не успевает — картинка становится легче
import type { Film } from './film'

const FULL_FPS = 60
// Ниже — устройство не успевает. Ровные 30 кадров бывают и сами, в режиме энергосбережения
const SLOW_FPS = 27
const SLOW_SAMPLES = 2
const SAMPLE_MS = 500
const STEP_DOWN = 0.75
const LOWEST_SCALE = 0.5
// Показ идёт рывками даже в самом лёгком виде: лучше сразу начать задание
const HOPELESS_FPS = 8

export function createConductor(film: Film, view: HTMLElement) {
  let scale = 1
  let hasBlur = true
  let isStale = true
  let frame = 0
  let isRunning = false

  function draw(seconds: number) {
    if (isStale) {
      isStale = false
      film.resize(view.clientWidth, view.clientHeight, scale, hasBlur)
    }
    film.draw(seconds)
  }

  // Сначала уходит размытие фона: его пропажа заметна меньше, чем грубая картинка
  function lighten(fps: number) {
    if (scale === LOWEST_SCALE) return
    if (fps < HOPELESS_FPS) {
      hasBlur = false
      scale = LOWEST_SCALE
    } else if (hasBlur) hasBlur = false
    else scale = Math.max(LOWEST_SCALE, scale * STEP_DOWN)
    isStale = true
  }

  // onFail — устройство не справляется или отрисовка сломалась: сцену дальше не показывать
  function run(duration: number, onTick: (seconds: number) => void, onEnd: () => void, onFail: () => void) {
    isRunning = true
    const interval = 1000 / FULL_FPS
    const started = performance.now()
    let last = started - interval
    let sampleStart = started
    let sampleFrames = 0
    let slowSamples = 0
    let hopelessSamples = 0

    function measure(now: number) {
      if (now - sampleStart < SAMPLE_MS) return
      const fps = (sampleFrames * 1000) / (now - sampleStart)
      const isSlow = fps < SLOW_FPS
      hopelessSamples = scale === LOWEST_SCALE && fps < HOPELESS_FPS ? hopelessSamples + 1 : 0
      slowSamples = isSlow ? slowSamples + 1 : 0
      if (slowSamples >= SLOW_SAMPLES) {
        slowSamples = 0
        lighten(fps)
      }
      sampleStart = now
      sampleFrames = 0
    }

    function tick(now: number) {
      const seconds = Math.max(0, now - started) / 1000
      if (seconds >= duration) return onEnd()
      onTick(seconds)
      if (!isRunning) return
      if (now - last >= interval - 1) {
        last = Math.max(last + interval, now - interval)
        try {
          draw(seconds)
        } catch {
          return onFail()
        }
        sampleFrames++
      }
      measure(now)
      if (hopelessSamples >= SLOW_SAMPLES) return onFail()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return started
  }

  return {
    draw,
    run,
    resize: () => { isStale = true },
    stop() {
      isRunning = false
      cancelAnimationFrame(frame)
    },
  }
}
