import header from './common.glsl?raw'
import screen from './screen.glsl?raw'
import space from './space.glsl?raw'
import particles from './particles.glsl?raw'
import light from './light.glsl?raw'
import earthUrl from './world.jpg'
import earthSmallUrl from './world-small.webp'
import galaxyUrl from './galaxy.webp'
import galaxySmallUrl from './galaxy-small.webp'
import mistUrl from './mist.webp'
import { uploadParticles } from './particles'
import { ramp } from './optics'
import { GRAPHICS_OPTIONS, isLightDevice, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'

export const DURATION = 9.6
export const FREEZE_AT = 8.85
const MAX_PIXELS = 1_450_000
const COMPACT_PIXELS = 620_000
const WEAK_PIXELS = 360_000
const SLOW_FRAME_MS = 29
const SLOW_FRAMES = 6
// Частицы, Земля и галактика
const REHEARSAL = [1, 5, 0]
const MATTER_END = 3.6
const TEXTURES = { world: earthUrl, cloud: mistUrl, spiral: galaxyUrl }
const WEAK_TEXTURES = { world: earthSmallUrl, cloud: mistUrl, spiral: galaxySmallUrl }

type Key = [number, number]

// Monotone cubic interpolation in log space: continuous camera velocity at each milestone
// without overshooting its target distance or jumping between orders of magnitude.
function cameraCurve(keys: Key[]) {
  const values = keys.map(([time, distance]) => [time, Math.log(distance)] as Key)
  const slopes = values.slice(1).map(([time, value], i) => {
    const [before, from] = values[i]!
    return (value - from) / (time - before)
  })
  const velocities = values.map((_, i) => {
    const left = slopes[i - 1] ?? 0
    const right = slopes[i] ?? 0
    return left * right > 0 ? 2 * left * right / (left + right) : 0
  })
  return (time: number) => {
    if (time <= values[0]![0]) return keys[0]![1]
    for (let i = 1; i < values.length; i++) {
      const [end, to] = values[i]!
      if (time > end) continue
      const [start, from] = values[i - 1]!
      const duration = end - start
      const f = (time - start) / duration
      const f2 = f * f
      const f3 = f2 * f
      return Math.exp((2 * f3 - 3 * f2 + 1) * from
        + (f3 - 2 * f2 + f) * duration * velocities[i - 1]!
        + (-2 * f3 + 3 * f2) * to
        + (f3 - f2) * duration * velocities[i]!)
    }
    return keys[keys.length - 1]![1]
  }
}

const heightAt = cameraCurve([
  [0, 0.39], [3.68, 0.74], [4.08, 12], [4.42, 4_500],
  [4.8, 320_000], [5.21, 4_600_000], [5.73, 23_100_000],
  [6.43, 630_000_000], [7, 5e9],
])
const orbitAt = cameraCurve([
  [0, 800], [5.54, 2.7], [6.34, 0.274], [6.92, 0.08], [7.84, 0.0005],
])
const atomAt = cameraCurve([[0, 25], [1.32, 1.4], [2.02, 0.191], [2.86, 0.094], [3.8, 0.011]])
const nucleusAt = cameraCurve([[0, 2.3], [0.5, 0.51], [1.31, 0.085], [2.1, 0.003], [2.85, 0.00012]])

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const handle = gl.createProgram()
  if (!handle) throw new Error('WebGL program unavailable')
  function attach(type: number, source: string) {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('WebGL shader unavailable')
    gl.shaderSource(shader, header + source)
    gl.compileShader(shader)
    gl.attachShader(handle!, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertex)
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(handle)
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle) ?? 'Shader link failed')
  const locations = new Map<string, WebGLUniformLocation | null>()
  function uniform(name: string) {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(handle!, name))
    return locations.get(name)!
  }
  function use(t: number) {
    gl.useProgram(handle)
    gl.uniform2f(uniform('res'), gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.uniform1f(uniform('time'), t)
  }
  return { use, uniform }
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  if (isSoftware(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  let disposed = false
  const isWeak = isWeakGraphics(gl)
  const initiallyCompact = isWeak || isLightDevice()
  let compact = initiallyCompact
  const compactPixels = isWeak ? WEAK_PIXELS : COMPACT_PIXELS
  let slowFrames = 0
  let previous = 0

  function dispose() {
    disposed = true
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    const pixels = compact ? compactPixels : MAX_PIXELS
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(pixels / (w * h)))
    const width = Math.max(1, Math.round(w * ratio))
    const height = Math.max(1, Math.round(h * ratio))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }

  async function load([key, url]: [string, string], unit: number) {
    const image = new Image()
    image.src = url
    await image.decode()
    if (disposed || !gl) return
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(background.uniform(key), unit)
  }

  // Контекст принадлежит только заставке. После неё на странице остаётся обычный WebP.
  let background: ReturnType<typeof program>
  let matter: ReturnType<typeof program>
  let count: number
  try {
    background = program(gl, screen, space)
    matter = program(gl, particles, light)
    count = uploadParticles(gl, compact)
    background.use(0)
  } catch {
    dispose()
    return null
  }

  function draw(t: number) {
    if (!gl || disposed) return
    if (gl.isContextLost()) throw new Error('WebGL context lost')
    slowFrames = (t - previous) * 1000 > SLOW_FRAME_MS ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    previous = t
    if (!compact && slowFrames >= SLOW_FRAMES) {
      compact = true
      resize()
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.disable(gl.BLEND)
    background.use(t)
    gl.uniform1f(background.uniform('height'), heightAt(t))
    gl.uniform1f(background.uniform('orbit'), orbitAt(t))
    gl.uniform1f(background.uniform('gal'), 0.83 * Math.exp(1.7 * (1 - ramp(6.48, FREEZE_AT, t)) ** 2))
    gl.uniform1f(background.uniform('dim'), ramp(8.42, FREEZE_AT, t))
    gl.uniform1i(background.uniform('compact'), compact ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (t >= MATTER_END) return
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    matter.use(t)
    gl.uniform1f(matter.uniform('atom'), atomAt(t))
    gl.uniform1f(matter.uniform('nucleus'), nucleusAt(t))
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, compact && !initiallyCompact ? Math.ceil(count * 0.56) : count)
  }

  // Чтение точки ждёт, пока видеокарта подготовит кадр, иначе она займётся этим после «Начать»
  function rehearse() {
    for (const seconds of REHEARSAL) {
      draw(seconds)
      gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, new Uint8Array(4))
    }
  }

  const textures = isWeak ? WEAK_TEXTURES : TEXTURES
  return { draw, rehearse, resize, dispose, ready: Promise.all(Object.entries(textures).map(load)) }
}
