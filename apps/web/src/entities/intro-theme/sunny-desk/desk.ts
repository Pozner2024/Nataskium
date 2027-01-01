// Показ «Солнечного стола»: сцена на видеокарте и пар над чашкой. Холсты лежат друг на друге
import { createConductor } from '../stage/conductor'
import { GRAPHICS_OPTIONS, isLightDevice, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'
import type { Art } from './art'
import type { Mesh } from './geometry'
import { motion } from './motion'
import { createRenderer, type Renderer } from './renderer'
import { createSteam, type Steam } from './steam'

export type Desk = {
  view: HTMLCanvasElement
  // Размеры CSS; scale 0–1 снижает чёткость. Холсты меняются при следующей отрисовке, иначе мелькнёт пустой кадр
  resize: (width: number, height: number, scale: number, hasBlur?: boolean) => void
  draw: (seconds: number) => void
  dispose: () => void
}

const LONGEST_SIDE = 1600
const SCENE_PIXELS = 1280 * 720
const PROBE = { width: 320, height: 180, seconds: 4.8 }
// Маленький кадр рисуется дольше — видеокарты нет или она не потянет сцену
const SLOWEST_PROBE_MS = 100
// Репетиция настоящих кадров: первые тени, все предметы с паром, стол без растения, неподвижный дисплей
const REHEARSAL = [0.6, 4.8, 7.6, motion.duration]
// Предел с запасом: на первом показе сюда входит сборка шейдеров
const LONGEST_REHEARSAL_MS = 3000

export function createDesk(scene: HTMLCanvasElement, steamCanvas: HTMLCanvasElement, mesh: Mesh, art: Art): Desk | null {
  const gl = scene.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: false, alpha: false })
  const ctx = steamCanvas.getContext('2d')
  if (!gl || !ctx || isSoftware(gl)) {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const isWeak = isWeakGraphics(gl)
  const renderer = createRenderer(gl, mesh, art, isWeak || isLightDevice(), !isWeak)
  let desk: Desk | undefined
  try {
    if (probe(gl, renderer, !isWeak) <= SLOWEST_PROBE_MS) {
      desk = buildDesk(scene, renderer, createSteam(ctx))
      if (rehearse(gl, desk, isWeak)) return desk
    }
    (desk ?? renderer).dispose()
    return null
  } catch (error) {
    (desk ?? renderer).dispose()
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
  const pose = motion.frame(PROBE.seconds, PROBE.width / PROBE.height)
  renderer.render(pose, hasBlur)
  waitForGraphics(gl)
  const started = performance.now()
  renderer.render(pose, hasBlur)
  waitForGraphics(gl)
  return performance.now() - started
}

// Те же размеры и состояния, что в показе: всё, что видеокарта готовит при первой встрече, она готовит под обложкой.
// false — не уложилась в предел
function rehearse(gl: WebGL2RenderingContext, desk: Desk, isWeak: boolean): boolean {
  const { draw } = createConductor(desk, desk.view, 0, isWeak)
  const started = performance.now()
  return REHEARSAL.every((seconds) => {
    draw(seconds)
    waitForGraphics(gl)
    return performance.now() - started <= LONGEST_REHEARSAL_MS
  })
}

function buildDesk(view: HTMLCanvasElement, renderer: Renderer, steam: Steam): Desk {
  let size = { width: 1, height: 1, scale: 1, hasBlur: true }
  let isStill = false
  let isDisposed = false

  function resize(width: number, height: number, scale: number, hasBlur = true) {
    const density = Math.min(window.devicePixelRatio || 1, LONGEST_SIDE / Math.max(width, height, 1))
    size = { width: Math.max(1, Math.floor(width * density)), height: Math.max(1, Math.floor(height * density)), scale, hasBlur }
    isStill = false
  }

  function fitView(scale: number) {
    const width = Math.max(1, Math.round(size.width * scale))
    const height = Math.max(1, Math.round(size.height * scale))
    if (view.width !== width) view.width = width
    if (view.height !== height) view.height = height
  }

  // Камера остановилась: один кадр в полном размере, чтобы совпасть по чёткости с фоном задания
  function drawStill(aspect: number) {
    if (isStill) return
    fitView(1)
    const pose = motion.frame(motion.duration, aspect)
    renderer.renderDisplay(pose)
    steam.draw(pose, view.width, view.height)
    isStill = true
  }

  function draw(seconds: number) {
    if (isDisposed) return
    const aspect = size.width / size.height
    if (seconds >= motion.stillFrom) return drawStill(aspect)
    isStill = false
    fitView(Math.min(1, Math.sqrt(SCENE_PIXELS / (size.width * size.height))) * size.scale)
    const pose = motion.frame(seconds, aspect)
    renderer.render(pose, size.hasBlur)
    steam.draw(pose, view.width, view.height)
  }

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    steam.dispose()
    renderer.dispose()
  }

  return { view, resize, draw, dispose }
}
