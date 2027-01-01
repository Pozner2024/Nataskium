// Показ интро: темп по часам, а не по числу кадров; устройство не успевает — картинка становится легче

export type Scene = {
  // Размеры CSS; scale 0–1 снижает чёткость
  resize: (width: number, height: number, scale: number, hasBlur?: boolean) => void
  draw: (seconds: number) => void
}

const FULL_FPS = 60
// Слабой видеокарте ровные 30 кадров: так ей хватает сил на более чёткую картинку
const WEAK_FPS = 30
// Ниже — рывки. Ровные 30 кадров бывают и сами, в режиме энергосбережения
const SLOW_FPS = 27
const SLOW_SAMPLES = 2
const SAMPLE_MS = 500
const REDUCED_SCALE = 0.75
const LOWEST_SCALE = 0.5
// Показ идёт рывками даже в самом лёгком виде: лучше сразу начать задание
const HOPELESS_FPS = 8

// Середина ряда: одна долгая заминка её не сдвигает
function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0
}

// До watchFrom (секунды показа) рывки чёткость не снижают: тяжёлая сцена ещё не началась
export function createConductor(scene: Scene, view: HTMLElement, watchFrom = 0, isWeak = false) {
  let scale = isWeak ? REDUCED_SCALE : 1
  let isStale = true
  let frame = 0
  let isRunning = false

  function draw(seconds: number) {
    if (isStale) {
      isStale = false
      scene.resize(view.clientWidth, view.clientHeight, scale, scale === 1)
    }
    scene.draw(seconds)
  }

  // Каждая смена размера холста — сама по себе заминка, поэтому ступеней две; размытие уходит вместе с первой
  function lighten(fps: number) {
    const next = fps < HOPELESS_FPS || (fps < SLOW_FPS && scale < 1) ? LOWEST_SCALE : REDUCED_SCALE
    if (next >= scale) return
    scale = next
    isStale = true
  }

  // onFail — устройство не справляется или отрисовка сломалась: сцену дальше не показывать
  function run(duration: number, onTick: (seconds: number) => void, onEnd: () => void, onFail: () => void) {
    isRunning = true
    const interval = 1000 / (isWeak ? WEAK_FPS : FULL_FPS)
    const started = performance.now()
    let last = started - interval
    let sampleStart = started
    let lastDrawn = started
    let frameTimes: number[] = []
    let slowSamples = 0
    let hopelessSamples = 0

    function isSlow(fps: number, seconds: number) {
      return fps < (seconds < watchFrom ? HOPELESS_FPS : SLOW_FPS)
    }

    function measure(now: number) {
      if (now - sampleStart < SAMPLE_MS || !frameTimes.length) return
      const fps = 1000 / median(frameTimes)
      hopelessSamples = scale === LOWEST_SCALE && fps < HOPELESS_FPS ? hopelessSamples + 1 : 0
      slowSamples = isSlow(fps, (now - started) / 1000) ? slowSamples + 1 : 0
      if (slowSamples >= SLOW_SAMPLES) {
        slowSamples = 0
        lighten(fps)
      }
      sampleStart = now
      frameTimes = []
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
        frameTimes.push(now - lastDrawn)
        lastDrawn = now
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
