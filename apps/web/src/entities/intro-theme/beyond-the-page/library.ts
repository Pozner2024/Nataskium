// Показ «За пределами страницы»: проверка видеокарты, репетиция под обложкой и размеры холста
import { GRAPHICS_OPTIONS, isLightDevice, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'
import type { IntroScene } from '../stage/useIntroStage'
import type { Art } from './art'
import { motion } from './motion'
import { createRenderer, type Renderer } from './renderer'

// Книга с буквами тяжелее соседних сцен: телефону — меньше точек
const SCENE_PIXELS = { full: 1280 * 720, light: 1120 * 630, phone: 960 * 480 }
// Короткая сторона холста на телефоне в точках CSS; у ноутбука и планшета она больше
const PHONE_SIDE = 500
const PROBE = { width: 320, height: 180, seconds: 3.4 }
// Маленький кадр рисуется дольше — видеокарты нет или она не потянет сцену
const SLOWEST_PROBE_MS = 100
// Репетиция настоящих кадров: листы в полёте, взлёт строк, воронка, узор
const REHEARSAL = [2.2, 4.4, 5.6, motion.duration]
// Предел с запасом: на первом показе сюда входит сборка шейдеров
const LONGEST_REHEARSAL_MS = 3000

export function createLibrary(view: HTMLCanvasElement, art: Art): IntroScene | null {
  const gl = view.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: false, alpha: false })
  if (!gl || isSoftware(gl)) {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const isWeak = isWeakGraphics(gl)
  const isLight = isWeak || isLightDevice()
  const renderer = createRenderer(gl, art, isLight)
  try {
    if (probe(gl, renderer, !isWeak) <= SLOWEST_PROBE_MS) {
      const library = buildLibrary(view, renderer, isLight)
      if (rehearse(gl, library, isWeak)) return library
    }
    renderer.dispose()
    return null
  } catch (error) {
    renderer.dispose()
    throw error
  }
}

// Чтение точки ждёт, пока видеокарта закончит кадр
function waitForGraphics(gl: WebGL2RenderingContext) {
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
}

// Сколько рисуется маленький кадр. Первый не считается: видеокарта ещё собирает шейдеры
function probe(gl: WebGL2RenderingContext, renderer: Renderer, hasBlur: boolean): number {
  gl.canvas.width = PROBE.width
  gl.canvas.height = PROBE.height
  gl.viewport(0, 0, PROBE.width, PROBE.height)
  renderer.resize(PROBE.width, PROBE.height)
  renderer.render(PROBE.seconds, hasBlur)
  waitForGraphics(gl)
  const started = performance.now()
  renderer.render(PROBE.seconds, hasBlur)
  waitForGraphics(gl)
  return performance.now() - started
}

// Всё, что видеокарта готовит при первой встрече, она готовит под обложкой. false — не уложилась в предел
function rehearse(gl: WebGL2RenderingContext, { view, resize, draw }: IntroScene, isWeak: boolean): boolean {
  const started = performance.now()
  resize(view.clientWidth, view.clientHeight, isWeak ? 0.75 : 1, !isWeak)
  return REHEARSAL.every((seconds) => {
    draw(seconds)
    waitForGraphics(gl)
    return performance.now() - started <= LONGEST_REHEARSAL_MS
  })
}

function buildLibrary(view: HTMLCanvasElement, renderer: Renderer, isLight: boolean): IntroScene {
  let size = { width: 1, height: 1, hasBlur: true }
  let isDisposed = false

  function pixelsFor(width: number, height: number): number {
    if (!isLight) return SCENE_PIXELS.full
    return Math.min(width, height) < PHONE_SIDE ? SCENE_PIXELS.phone : SCENE_PIXELS.light
  }

  // Холст меняется при следующей отрисовке, иначе мелькнёт пустой кадр
  function resize(width: number, height: number, scale: number, hasBlur = true) {
    const area = Math.max(1, width * height)
    const density = Math.min(window.devicePixelRatio || 1, Math.sqrt(pixelsFor(width, height) / area)) * scale
    size = { width: Math.max(1, Math.round(width * density)), height: Math.max(1, Math.round(height * density)), hasBlur }
  }

  function fitView({ width, height }: { width: number; height: number }) {
    if (view.width === width && view.height === height) return
    view.width = width
    view.height = height
    renderer.resize(width, height)
  }

  function draw(seconds: number) {
    if (isDisposed) return
    fitView(size)
    renderer.render(seconds, size.hasBlur)
  }

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    renderer.dispose()
  }

  return { view, resize, draw, dispose }
}
