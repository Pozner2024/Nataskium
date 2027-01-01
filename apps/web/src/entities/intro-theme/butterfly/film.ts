// Показ целиком: рисунок карандашом поверх сцены, затем полёт. Холсты лежат друг на друге
import { createConductor } from '../stage/conductor'
import { GRAPHICS_OPTIONS, isLightDevice, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'
import type { Art } from './art'
import { createFlight, FULL_REVEAL, type Flight, type Framing } from './flight'
import { createIllustration } from './ink'
import { clamp, createRandom } from './math'
import { motion } from './motion'
import { createPencil } from './pencil'
import type { Room } from './room'

export type Film = {
  gl: WebGL2RenderingContext
  view: HTMLCanvasElement
  // Размеры CSS; scale 0–1 снижает качество. Холсты меняются при следующей отрисовке, иначе мелькнёт пустой кадр
  resize: (width: number, height: number, scale: number, hasBlur?: boolean) => void
  draw: (playbackSeconds: number) => void
  // Последний кадр без бабочек из маски, всегда в полном качестве. До показа его можно снять заранее
  drawPage: (mask: number) => void
  // Полёт окончен: память, нужная только ему, освобождается, и draw дальше показывает страницу
  land: () => void
  dispose: () => void
}

const RANDOM_SEED = 72
const LONGEST_SIDE = 1600
const FLIGHT_PIXELS = 1280 * 720
const PAGE_PIXELS = 1440 * 900
// Рисунок занимает столько точек, когда масштаб равен единице
const DRAWING_WIDTH = 740
const DRAWING_HEIGHT = 490
// Краска закрыла рисунок целиком
const COVERED_RADIUS = 358
const SAME_MOMENT = 0.0005
const WARMUP_SIZE = { width: 320, height: 180 }
// Полёт над классом
const CLASSROOM = { time: 6.08, playbackTime: 4.9 }
// Взлёт со страницы: тень крыльев, размытия ещё нет
const TAKEOFF = { time: 3.6, playbackTime: 2.9 }
// Репетиция настоящих кадров: лист с краской, тень крыльев, открывшийся класс, размытие, стекло
const REHEARSAL = [2.02, 2.75, 3.65, 4.6, 6.3]
// Предел с запасом: на первом показе сюда входит сборка шейдеров, на iPhone 12 одна заняла 326 мс
const LONGEST_REHEARSAL_MS = 3000
// Маленький кадр рисуется дольше — видеокарты нет или она не потянет полёт
const SLOWEST_PROBE_MS = 100

type Size = { width: number; height: number; scale: number; hasBlur: boolean }

function framingAt(t: number, width: number, height: number): Framing {
  const closer = motion.ramp(t, 0, motion.closure) * (1 - motion.ramp(t, motion.closure, 2.44))
  const scale = Math.min(width / DRAWING_WIDTH, height / DRAWING_HEIGHT) * (1 + 0.13 * closer)
  return { scale, offsetX: scale * 15 * closer, offsetY: scale * 18 * closer }
}

export function createFilm(scene: HTMLCanvasElement, pencil: HTMLCanvasElement, room: Room, art: Art): Film | null {
  const gl = scene.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: true, alpha: false })
  const ctx = pencil.getContext('2d')
  if (!gl || !ctx || isSoftware(gl)) {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const isWeak = isWeakGraphics(gl)
  const flight = createFlight(gl, room, art, isLightDevice(), !isWeak)
  let film: Film | undefined
  try {
    if (warmUp(gl, flight, !isWeak) > SLOWEST_PROBE_MS) {
      flight.dispose()
      return null
    }
    film = buildFilm(gl, ctx, flight)
    if (rehearse(film, isWeak)) return film
    film.dispose()
    return null
  } catch (error) {
    (film ?? flight).dispose()
    throw error
  }
}

// Сколько рисуется маленький кадр. Первые два не считаются: видеокарта собирает шейдеры отдельно для каждого
// способа смешивания и холста, и без прогрева делала бы это посреди показа
function warmUp(gl: WebGL2RenderingContext, flight: Flight, hasBlur: boolean): number {
  gl.canvas.width = WARMUP_SIZE.width
  gl.canvas.height = WARMUP_SIZE.height
  const drawFrame = (moment: typeof CLASSROOM, isWarmUp: boolean) => {
    flight.render({ ...WARMUP_SIZE, ...moment, reveal: FULL_REVEAL, isWarmUp, hasBlur })
    waitForGraphics(gl)
  }
  drawFrame(TAKEOFF, true)
  drawFrame(CLASSROOM, true)
  const started = performance.now()
  drawFrame(CLASSROOM, false)
  return performance.now() - started
}

// Те же размеры и состояния, что в показе: всё, что видеокарта готовит при первой встрече, она готовит под обложкой.
// false — не уложилась в предел
function rehearse(film: Film, isWeak: boolean): boolean {
  const { draw } = createConductor(film, film.view, motion.playbackFlight, isWeak)
  const started = performance.now()
  return REHEARSAL.every((seconds) => {
    draw(seconds)
    waitForGraphics(film.gl)
    return performance.now() - started <= LONGEST_REHEARSAL_MS
  })
}

// Чтение точки ждёт, пока видеокарта закончит кадр
function waitForGraphics(gl: WebGL2RenderingContext) {
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
}

function buildFilm(gl: WebGL2RenderingContext, ctx: CanvasRenderingContext2D, flight: Flight): Film {
  const scene = gl.canvas as HTMLCanvasElement
  const pencil = ctx.canvas
  // Порядок важен: штрихи рисунка и волокна карандаша берут числа из одного ряда
  const random = createRandom(RANDOM_SEED)
  const illustration = createIllustration(random)
  const drawnPencil = createPencil(random)
  let size: Size = { width: 1, height: 1, scale: 1, hasBlur: true }
  let isStale = true
  let isLanded = false
  let isDisposed = false
  let lastTime = -1

  function resize(width: number, height: number, scale: number, hasBlur = true) {
    const density = Math.min(window.devicePixelRatio || 1, LONGEST_SIDE / Math.max(width, height, 1))
    size = { width: Math.max(1, Math.floor(width * density)), height: Math.max(1, Math.floor(height * density)), scale, hasBlur }
    isStale = true
  }

  function fitPencil() {
    if (pencil.width !== size.width) pencil.width = size.width
    if (pencil.height !== size.height) pencil.height = size.height
  }

  function fitScene(pixels: number, scale: number) {
    const ratio = Math.min(1, Math.sqrt(pixels / (size.width * size.height))) * scale
    const width = Math.max(1, Math.round(size.width * ratio))
    const height = Math.max(1, Math.round(size.height * ratio))
    if (scene.width !== width) scene.width = width
    if (scene.height !== height) scene.height = height
  }

  function drawScene(time: number, playbackTime: number, reveal: number, framing: Framing | null, mask = 0) {
    if (playbackTime >= motion.duration) fitScene(PAGE_PIXELS, 1)
    else fitScene(FLIGHT_PIXELS, size.scale)
    flight.render({ time, playbackTime, width: size.width, height: size.height, reveal, framing, mask, hasBlur: size.hasBlur })
  }

  // Пока идёт рисунок, лист под ним неподвижен: сцена снята один раз, а наезд делает CSS
  function drawPaper({ scale, offsetX, offsetY }: Framing) {
    const base = framingAt(motion.unfold, size.width, size.height)
    if (isStale || lastTime >= motion.unfold) drawScene(0, 0, 0, base)
    scene.style.transform = `translate(${(100 * offsetX) / size.width}%, ${(100 * offsetY) / size.height}%) scale(${scale / base.scale})`
  }

  function drawIllustration(t: number, radius: number, { scale, offsetX, offsetY }: Framing) {
    ctx.save()
    ctx.setTransform(scale, 0, 0, scale, size.width * 0.5 + offsetX, size.height * 0.5 + offsetY)
    if (radius < COVERED_RADIUS) illustration.draw(ctx, t, radius)
    if (t < motion.pencilExit) drawnPencil.draw(ctx, t, illustration.nib(t))
    ctx.restore()
  }

  function draw(playbackSeconds: number) {
    if (isDisposed) return
    if (isLanded) return drawPage(0)
    const t = motion.sourceTime(playbackSeconds)
    if (!isStale && Math.abs(t - lastTime) < SAME_MOMENT) return
    const framing = t < motion.flight ? framingAt(t, size.width, size.height) : null
    const amount = clamp((t - motion.unfold) / (motion.flight - motion.unfold))
    const radius = FULL_REVEAL * (0.74 * amount + 0.26 * motion.ramp(amount, 0, 1))
    if (isStale) {
      fitPencil()
      drawnPencil.fit(framingAt(motion.unfold, size.width, size.height).scale)
    }
    if (framing && t < motion.unfold) drawPaper(framing)
    else {
      scene.style.transform = ''
      drawScene(t, playbackSeconds, radius, framing)
    }
    if (framing) ctx.clearRect(0, 0, size.width, size.height)
    // Пустой холст поверх полёта браузер всё равно накладывал бы в каждом кадре
    pencil.style.visibility = framing ? '' : 'hidden'
    isStale = false
    lastTime = t
    if (framing) drawIllustration(t, radius, framing)
  }

  function drawPage(mask: number) {
    if (isDisposed) return
    scene.style.transform = ''
    drawScene(motion.sourceTime(motion.duration), motion.duration, FULL_REVEAL, null, mask)
    // На холсте другая картинка: следующий draw рисует свой кадр заново
    isStale = true
  }

  function land() {
    if (isLanded || isDisposed) return
    isLanded = true
    scene.style.transform = ''
    releasePencil()
    flight.land()
  }

  function releasePencil() {
    drawnPencil.dispose()
    pencil.width = pencil.height = 0
  }

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    releasePencil()
    flight.dispose()
  }

  return { gl, view: scene, resize, draw, drawPage, land, dispose }
}
