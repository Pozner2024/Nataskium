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
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return SOFTWARE_RENDERER.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))
}

// Есть ли WebGL 2 на настоящей видеокарте: спрашиваем до загрузки сцены, чтобы не качать её зря
export function hasGraphics(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2', GRAPHICS_OPTIONS)
  if (!gl) return false
  const isReal = !isSoftware(gl)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return isReal
}
