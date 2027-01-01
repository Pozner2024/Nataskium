import { readHardwareProbe, rendererName } from './rendererInfo'

// Видеокарты недорогих и старых телефонов: тяжёлые сцены сразу начинаются в лёгком виде, а не после первых рывков.
// Safari модель не называет, поэтому айфоны сюда не попадают
const WEAK_RENDERER = /adreno \(tm\) ([2-5]\d\d|6[01]\d)\b|mali-(4\d\d|t\d+|g31|g5[127])\b|powervr (sgx|rogue ge)/i

// Firefox вместо модели называет старую из того же семейства: «Mali-T760, or similar» бывает и на быстром телефоне
const VAGUE_RENDERER = /or similar/i

let isWeak: boolean | undefined

export function isWeakRenderer(name: string): boolean {
  return WEAK_RENDERER.test(name) && !VAGUE_RENDERER.test(name)
}

export function isWeakGraphics(gl: WebGL2RenderingContext): boolean {
  return isWeakRenderer(rendererName(gl))
}

// Холст, на котором сцена уже рисует: новый контекст не нужен
export function isWeakView(view: HTMLCanvasElement): boolean {
  const gl = view.getContext('webgl2')
  return !!gl && isWeakGraphics(gl)
}

// Когда холста сцены ещё нет. Видеокарта не меняется, поэтому спрашиваем один раз
export function hasWeakGraphics(): boolean {
  const name = readHardwareProbe()
  if (name !== undefined) return isWeakRenderer(name)
  if (isWeak !== undefined) return isWeak
  const gl = document.createElement('canvas').getContext('webgl2')
  // При временной потере видеокарты разрешаем следующую попытку.
  if (!gl) return false
  try {
    if (gl.isContextLost?.()) return false
    isWeak = isWeakGraphics(gl)
    return isWeak
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
