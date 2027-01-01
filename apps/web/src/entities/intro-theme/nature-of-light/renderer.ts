import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { isPhoneScreen } from '../stage/phone'
import { isWeakGraphics } from '../stage/weakGraphics'
import { createMotion, EVENTS, type Vec3 } from './motion'
import { COARSE_CELL, FINISH_FRAGMENT, FULLSCREEN_VERTEX, SCENE_FRAGMENT, STRETCH_FRAGMENT } from './shaders'
import { SPECTRUM_HEIGHT, SPECTRUM_WIDTH, bakeSpectrum } from './spectrum'

export { EVENTS, NATURE_OF_LIGHT_SECONDS } from './motion'

const MAX_PIXELS = 1_320_000
// Плотность экрана (Retina) сверх предела точек ничего не добавляет: холст 1920x1080 и полный экран рисуются одинаково
const MAX_DENSITY = 2
// Качество — доля точек по стороне. Быстрая видеокарта получает больше предела, медленная меньше
const MAX_QUALITY = 1.6
// Прибавка сверх этого — только пока хватает скорости: ею жертвуем раньше, чем плавностью
const SPARE_QUALITY = 1.25
// Обычному экрану хватает небольшого запаса точек, плотному — его собственных, но не больше 2,5
const MIN_DENSITY_LIMIT = 1.25
const MAX_DENSITY_LIMIT = 2.5
const MIN_QUALITY = 0.3
// Телефон рисует упрощённый кадр, зато не мельче половины своего предела: ниже картинка размыта
const MIN_LIGHT_QUALITY = 0.5
// Быстрые устройства — 60 к/с, остальные — ровные 30. Пороги чуть ниже: на 60, 120 и 144 Гц пропускается одинаковое число кадров
const FAST_FRAME_MS = 1000 / 60
const CALM_FRAME_MS = 1000 / 30
const FAST_INTERVAL_MS = 12.5
const CALM_INTERVAL_MS = 29
// Сколько видеокарта может рисовать самый тяжёлый кадр: с запасом на остальную страницу
const FAST_BUDGET_MS = 9
const CALM_BUDGET_MS = 20
// Ради 60 к/с резкостью жертвуем только немного
const FAST_MIN_QUALITY = 0.8
const WARM_UP_FRAMES = 2
const SAMPLE_FRAMES = 4
// На 90 Гц быстрый режим даёт 45 к/с, шаг в 1,33 раза длиннее обычного: это не медленная видеокарта
const SLOW_BEFORE_SPECTRUM = 1.4
const SLOW_DURING_SPECTRUM = 1.7
const QUALITY_STEP = 0.88
const BIGGEST_STEP = 0.5
const IDLE_GAP_MS = 200
// Пробные кадры — самые тяжёлые места интро, в половину стороны
const PROBE_QUALITY = 0.5
const PROBE_SECONDS = [1.9, 1.9, 3.3, 5.4]
// Свет в линзе — самый тяжёлый кадр. Слабой видеокарте хватает его одного
const WEAK_PROBE_SECONDS = [5.4]
const PROBE_TIMEOUT_MS = 3000
const PROBE_POLL_MS = 4
// Ниже этой доли упрощается и сам кадр: меньше отражений в стекле и выборок размытия
const SIMPLE_QUALITY = 0.6
const DETAIL = { full: { bounces: 9, taps: 16 }, simple: { bounces: 6, taps: 8 } }
const GRAIN_FPS = 24
const COMPILE_TIMEOUT_MS = 8000
const COMPILE_POLL_MS = 30

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

function link(gl: WebGL2RenderingContext, fragmentSource: string): WebGLProgram | null {
  const program = gl.createProgram()
  const vertex = compile(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource)
  if (program && vertex && fragment) {
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
  }
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  return program
}

// Большой шейдер собирается до нескольких секунд. Где браузер умеет делать это в фоне, ждём, не замораживая страницу
async function isLinked(gl: WebGL2RenderingContext, program: WebGLProgram | null, deadline: number, signal?: AbortSignal): Promise<boolean> {
  if (!program) return false
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  while (!signal?.aborted && !gl.isContextLost() && performance.now() < deadline) {
    if (!parallel || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      return Boolean(gl.getProgramParameter(program, gl.LINK_STATUS))
    }
    await new Promise((resolve) => setTimeout(resolve, COMPILE_POLL_MS))
  }
  return false
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(...v)
  return [v[0] / length, v[1] / length, v[2] / length]
}

// firstSecond — кадр, который виден до начала интро
export async function createNatureOfLightRenderer(canvas: HTMLCanvasElement, firstSecond = 0, signal?: AbortSignal) {
  if (signal?.aborted) return null
  const device = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: false, alpha: false, depth: false })
  if (!device) return null
  const gl = device
  // Свет складывается из тусклых слагаемых: восьми бит на канал не хватает
  if (isSoftware(gl) || (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const isWeak = isWeakGraphics(gl)
  const isLight = isPhoneScreen() || isWeak
  const minQuality = isLight ? MIN_LIGHT_QUALITY : MIN_QUALITY
  const deadline = performance.now() + COMPILE_TIMEOUT_MS
  const scene = link(gl, isLight ? SCENE_FRAGMENT.replace('#version 300 es\n', '#version 300 es\n#define LIGHT_DEVICE\n') : SCENE_FRAGMENT)
  const stretch = link(gl, STRETCH_FRAGMENT)
  const finish = link(gl, FINISH_FRAGMENT)
  if (!(await isLinked(gl, scene, deadline, signal)) || !(await isLinked(gl, stretch, deadline, signal)) || !(await isLinked(gl, finish, deadline, signal)) || !scene || !stretch || !finish || signal?.aborted) {
    gl.deleteProgram(scene)
    gl.deleteProgram(stretch)
    gl.deleteProgram(finish)
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }

  const at = (program: WebGLProgram, name: string) => gl.getUniformLocation(program, name)
  const sceneAt = {
    resolution: at(scene, 'resolution'), eye: at(scene, 'eye'), view: at(scene, 'view'), lens: at(scene, 'lens'), front: at(scene, 'front'),
    glow: at(scene, 'glow'), aperture: at(scene, 'aperture'), focus: at(scene, 'focus'), spectrum: at(scene, 'spectrum'), bounces: at(scene, 'bounces'),
    cell: at(scene, 'cell'),
  }
  const stretchAt = { coarse: at(stretch, 'coarse') }
  const finishAt = { scene: at(finish, 'scene'), resolution: at(finish, 'resolution'), glow: at(finish, 'glow'), seed: at(finish, 'seed'), taps: at(finish, 'taps'), settle: at(finish, 'settle') }

  function texture(unit: number, min: number) {
    const map = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, map)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return map
  }

  const spectrumMap = texture(1, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SPECTRUM_WIDTH, SPECTRUM_HEIGHT, 0, gl.RGBA, gl.FLOAT, bakeSpectrum())
  const lightMap = texture(0, gl.LINEAR_MIPMAP_LINEAR)
  const lightBuffer = gl.createFramebuffer()
  const coarseMap = texture(2, gl.LINEAR)
  const coarseBuffer = gl.createFramebuffer()
  const depth = gl.createRenderbuffer()
  const vertices = gl.createVertexArray()
  gl.bindVertexArray(vertices)

  let motion = createMotion(1)
  let ratio = 0
  let coarse = { width: 1, height: 1 }
  let quality = 1
  let disposed = false
  let shown = 0
  let warmUp = WARM_UP_FRAMES
  let intervals: number[] = []
  let isFast = false
  let lastSpent = 0
  let drawnAt = 0
  let pending: { fence: WebGLSync; since: number } | null = null

  // Сколько рисовался последний кадр; null — ещё не готов
  function takeFinished(): number | null {
    if (!pending || gl.getSyncParameter(pending.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return null
    const spent = performance.now() - pending.since
    dropPending()
    return spent
  }

  function dropPending() {
    if (pending) gl.deleteSync(pending.fence)
    pending = null
  }

  // Как в «Механике»: прогрев, среднее по нескольким кадрам, ступени. Сначала уходит прибавка плотности
  // сверх SPARE_QUALITY, затем 60 к/с сменяются на ровные 30, и только потом картинка становится грубее. Назад не возвращаемся: метания заметнее
  function checkSpeed(interval: number, time: number) {
    if (warmUp > 0) {
      warmUp--
      return
    }
    intervals.push(interval)
    if (intervals.length < SAMPLE_FRAMES) return
    const average = intervals.reduce((sum, value) => sum + value, 0) / SAMPLE_FRAMES
    intervals = []
    const slack = time < EVENTS.prismOut ? SLOW_BEFORE_SPECTRUM : SLOW_DURING_SPECTRUM
    if (average < (isFast ? FAST_FRAME_MS : CALM_FRAME_MS) * slack) return
    warmUp = WARM_UP_FRAMES
    if (quality > SPARE_QUALITY) {
      quality = SPARE_QUALITY
      allocate()
      return
    }
    if (isFast) {
      isFast = false
      if (average < CALM_FRAME_MS * slack) return
    }
    if (quality <= minQuality) return
    quality = Math.max(minQuality, quality * Math.max(BIGGEST_STEP, Math.min(QUALITY_STEP, Math.sqrt(CALM_FRAME_MS / average))))
    allocate()
  }

  // Возвращает true, если кадр нарисован
  function render(time: number): boolean {
    shown = time
    if (disposed || !ratio || gl.isContextLost()) return false
    const now = performance.now()
    // Прошлый кадр ещё рисуется — новый пропускаем: иначе копится очередь и страница замирает
    if (pending) {
      const spent = takeFinished()
      if (spent === null) return false
      lastSpent = spent
    }
    if (now - drawnAt < (isFast ? FAST_INTERVAL_MS : CALM_INTERVAL_MS)) return false
    if (now - drawnAt < IDLE_GAP_MS || lastSpent > IDLE_GAP_MS) checkSpeed(now - drawnAt, time)
    else {
      warmUp = WARM_UP_FRAMES
      intervals = []
    }
    drawnAt = now
    draw()
    return true
  }

  function draw() {
    const detail = isLight || quality < SIMPLE_QUALITY ? DETAIL.simple : DETAIL.full
    const frame = motion(shown)
    const toTarget = minus(frame.target, frame.position)
    const forward = normalize(toTarget)
    const right = normalize(cross(forward, [0, 1, 0]))
    const up = cross(right, forward)

    gl.useProgram(scene)
    gl.uniform2f(sceneAt.resolution, canvas.width, canvas.height)
    gl.uniform3fv(sceneAt.eye, frame.position)
    gl.uniformMatrix3fv(sceneAt.view, false, [...right, ...up, ...forward])
    gl.uniform1f(sceneAt.lens, frame.lens)
    gl.uniform1f(sceneAt.front, frame.front)
    gl.uniform1f(sceneAt.glow, frame.glow)
    gl.uniform1f(sceneAt.aperture, frame.aperture)
    gl.uniform1f(sceneAt.focus, Math.hypot(...toTarget))
    gl.uniform1i(sceneAt.spectrum, 1)
    gl.uniform1i(sceneAt.bounces, detail.bounces)
    // Сначала весь кадр редкими точками, затем подробно — только края и прожилки
    gl.bindFramebuffer(gl.FRAMEBUFFER, coarseBuffer)
    gl.viewport(0, 0, coarse.width, coarse.height)
    gl.uniform1f(sceneAt.cell, COARSE_CELL)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, lightBuffer)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.enable(gl.DEPTH_TEST)
    // Очистка избавляет телефон от загрузки прошлого кадра в память плиток
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(stretch)
    gl.uniform1i(stretchAt.coarse, 2)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.useProgram(scene)
    gl.uniform1f(sceneAt.cell, 1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.DEPTH_TEST)
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT])

    gl.useProgram(finish)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.activeTexture(gl.TEXTURE0)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(finishAt.scene, 0)
    gl.uniform2f(finishAt.resolution, canvas.width, canvas.height)
    gl.uniform1f(finishAt.glow, frame.glow)
    gl.uniform1f(finishAt.settle, frame.settle)
    gl.uniform1f(finishAt.seed, Math.floor(shown * GRAIN_FPS) % 64)
    gl.uniform1i(finishAt.taps, detail.taps)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    track()
  }

  function track() {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence) pending = { fence, since: performance.now() }
    gl.flush()
  }

  function attach(unit: number, buffer: WebGLFramebuffer | null, map: WebGLTexture | null, width: number, height: number) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0)
  }

  function allocate(): boolean {
    if (disposed || gl.isContextLost()) return false
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return false
    const screen = window.devicePixelRatio || 1
    const limit = Math.min(MAX_DENSITY_LIMIT, Math.max(MIN_DENSITY_LIMIT, screen))
    const density = Math.min(limit, Math.min(screen, MAX_DENSITY, Math.sqrt(MAX_PIXELS / (width * height))) * quality)
    const columns = Math.max(1, Math.round(width * density))
    const rows = Math.max(1, Math.round(height * density))
    if (canvas.width === columns && canvas.height === rows && ratio) return false
    canvas.width = columns
    canvas.height = rows
    ratio = width / height
    motion = createMotion(ratio)
    coarse = { width: Math.ceil(columns / COARSE_CELL), height: Math.ceil(rows / COARSE_CELL) }
    attach(0, lightBuffer, lightMap, columns, rows)
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, columns, rows)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
    attach(2, coarseBuffer, coarseMap, coarse.width, coarse.height)
    return true
  }

  // Новый размер очищает холст, поэтому рисуем сразу, не дожидаясь прошлого кадра
  function resize() {
    if (!allocate()) return
    dropPending()
    draw()
  }

  // До «Начать»: первый кадр прогревает шейдеры, по следующим видно скорость на самых тяжёлых местах.
  // Их время складывается: один кадр быстрой видеокарты короче точности таймера
  async function probe() {
    quality = PROBE_QUALITY
    if (!allocate()) return !disposed && !signal?.aborted && !gl.isContextLost()
    // Первый кадр прогревает шейдеры. Слабой GPU не нужно очередь из четырёх кадров:
    // на тяжёлом участке с линзой измеряем второй кадр и сразу выбираем спокойные 30 к/с.
    const sample = isWeak ? WEAK_PROBE_SECONDS : PROBE_SECONDS.slice(0, 1)
    if (await timeFrames(sample) === null) return false
    const single = await timeFrames(sample)
    if (single === null) return false
    let spent = single
    if (!isWeak && single <= IDLE_GAP_MS) {
      const total = await timeFrames(PROBE_SECONDS)
      if (total === null) return false
      spent = total / PROBE_SECONDS.length
    }
    const fits = (budget: number) => PROBE_QUALITY * Math.sqrt(budget / Math.max(spent, 0.5))
    isFast = !isWeak && fits(FAST_BUDGET_MS) >= FAST_MIN_QUALITY
    quality = isFast ? Math.min(MAX_QUALITY, fits(FAST_BUDGET_MS)) : Math.min(1, Math.max(minQuality, fits(CALM_BUDGET_MS)))
    shown = firstSecond
    allocate()
    dropPending()
    if (signal?.aborted || disposed || gl.isContextLost()) return false
    draw()
    return true
  }

  // null — показ отменён. Не уложились в предел — это просто медленная видеокарта: интро пойдёт в самом лёгком виде
  async function timeFrames(seconds: readonly number[]): Promise<number | null> {
    const started = performance.now()
    const isCancelled = () => signal?.aborted || disposed || gl.isContextLost()
    for (const time of seconds) {
      if (isCancelled()) return null
      dropPending()
      shown = time
      draw()
    }
    while (!isCancelled() && takeFinished() === null && performance.now() - started < PROBE_TIMEOUT_MS) {
      await new Promise((resolve) => setTimeout(resolve, PROBE_POLL_MS))
    }
    return isCancelled() ? null : performance.now() - started
  }

  function dispose() {
    if (disposed) return
    disposed = true
    dropPending()
    gl.deleteTexture(spectrumMap)
    gl.deleteTexture(lightMap)
    gl.deleteFramebuffer(lightBuffer)
    gl.deleteTexture(coarseMap)
    gl.deleteFramebuffer(coarseBuffer)
    gl.deleteRenderbuffer(depth)
    gl.deleteVertexArray(vertices)
    gl.useProgram(null)
    gl.deleteProgram(scene)
    gl.deleteProgram(stretch)
    gl.deleteProgram(finish)
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  // Пропуск или уход со страницы отменяет ещё не готовую сцену, не дожидаясь пробного кадра.
  signal?.addEventListener('abort', dispose, { once: true })
  try {
    if (!(await probe()) || signal?.aborted || gl.isContextLost()) {
      dispose()
      return null
    }
    return { render, resize, dispose }
  } catch (error) {
    dispose()
    throw error
  } finally {
    signal?.removeEventListener('abort', dispose)
  }
}
