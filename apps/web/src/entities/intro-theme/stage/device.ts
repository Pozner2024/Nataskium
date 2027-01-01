import { recordHardwareProbe, rendererName } from './rendererInfo'

// Слабые и узкие экраны получают лёгкие текстуры и карту теней: памяти там мало
const SMALL_SIDE = 768
const WEAK_CORES = 4
const WEAK_MEMORY = 4
// Отрисовка процессором: одна сборка шейдеров останавливает страницу на 15–20 секунд, поэтому узнаём её заранее
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i
export const GRAPHICS_OPTIONS: WebGLContextAttributes = { failIfMajorPerformanceCaveat: true }

export function isLightDevice(): boolean {
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & { deviceMemory?: number }
  const isWeak = (hardwareConcurrency || WEAK_CORES) <= WEAK_CORES || (deviceMemory ?? Infinity) <= WEAK_MEMORY
  return isWeak || Math.min(window.innerWidth, window.innerHeight) < SMALL_SIDE
}

export function isSoftware(gl: WebGL2RenderingContext): boolean {
  return SOFTWARE_RENDERER.test(rendererName(gl))
}

// Есть ли WebGL 2 на настоящей видеокарте: спрашиваем до загрузки сцены, чтобы не качать её зря
export function hasGraphics(): boolean {
  // Проверку наличия ускорения не кэшируем: временная потеря контекста не должна отключать следующее интро.
  recordHardwareProbe()
  const gl = document.createElement('canvas').getContext('webgl2', GRAPHICS_OPTIONS)
  if (!gl) return false
  try {
    const name = rendererName(gl)
    if (gl.isContextLost?.() || SOFTWARE_RENDERER.test(name)) return false
    recordHardwareProbe(name)
    return true
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
