import header from './common.glsl?raw'
import screen from './screen.glsl?raw'
import space from './space.glsl?raw'
import particles from './particles.glsl?raw'
import light from './light.glsl?raw'
import earthUrl from './world.jpg'
import galaxyUrl from './galaxy.webp'
import mistUrl from './mist.webp'
import { uploadParticles } from './particles'
import { ramp } from './optics'

export const DURATION = 9.6
export const FREEZE_AT = 8.85
const MAX_PIXELS = 1_450_000
const COMPACT_PIXELS = 620_000
const SLOW_FRAME_MS = 44
const SLOW_FRAMES = 4
const MATTER_END = 3.6
const TEXTURES = { world: earthUrl, cloud: mistUrl, spiral: galaxyUrl }

// Интерполяция в логарифмическом масштабе сохраняет движение между порядками величин.
function scale(t: number, keys: [number, number][]) {
  let [start, from] = keys[0]!
  for (const [end, to] of keys.slice(1)) {
    if (t <= end) {
      const fraction = (t - start) / (end - start)
      return from * (to / from) ** ((fraction + ramp(start, end, t)) / 2)
    }
    start = end
    from = to
  }
  return from
}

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
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  let disposed = false
  let compact = navigator.hardwareConcurrency <= 4
  let slowFrames = 0
  let previous = 0

  function dispose() {
    disposed = true
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth)
    const h = Math.max(1, canvas.clientHeight)
    const pixels = compact ? COMPACT_PIXELS : MAX_PIXELS
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(pixels / (w * h)))
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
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
    slowFrames = (t - previous) * 1000 > SLOW_FRAME_MS ? slowFrames + 1 : 0
    previous = t
    if (!compact && slowFrames >= SLOW_FRAMES) {
      compact = true
      resize()
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.disable(gl.BLEND)
    background.use(t)
    gl.uniform1f(background.uniform('height'), scale(t, [
      [0, 0.39], [3.68, 0.74], [4.14, 3.6], [4.54, 24], [4.84, 95000],
      [5.25, 3900000], [5.59, 23100000], [6.38, 630000000], [7, 5e9],
    ]))
    gl.uniform1f(background.uniform('orbit'), scale(t, [[0, 800], [5.59, 2.7], [6.36, 0.274], [6.9, 0.08], [7.84, 0.0005]]))
    gl.uniform1f(background.uniform('gal'), 0.83 * Math.exp(2.85 * (1 - ramp(6.48, FREEZE_AT, t)) ** 2))
    gl.uniform1f(background.uniform('dim'), ramp(8.42, FREEZE_AT, t))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (t >= MATTER_END) return
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    matter.use(t)
    gl.uniform1f(matter.uniform('atom'), scale(t, [[0, 25], [1.32, 1.4], [2.02, 0.191], [2.86, 0.094], [3.8, 0.011]]))
    gl.uniform1f(matter.uniform('nucleus'), scale(t, [[0, 2.3], [0.5, 0.51], [1.31, 0.085], [2.1, 0.003], [2.85, 0.00012]]))
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count)
  }

  return { draw, resize, dispose, ready: Promise.all(Object.entries(TEXTURES).map(load)) }
}
