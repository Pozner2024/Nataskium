import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { VERTEX, FRAGMENT } from './shaders'
import { isWeakGraphics } from '../stage/weakGraphics'

export const DURATION = 7.2
const MAX_PIXELS = 1_160_000
const COMPACT_PIXELS = 560_000
const LOW_PIXELS = 300_000
const SLOW_FRAME_MS = 48
const SLOW_FRAME_LIMIT = 4
// Полёт и взгляд сверху
const REHEARSAL = [3, 6, 0]
const ROWS = 31
const ROW_DEPTH = 8.5
const CORRIDOR = 5.2
const BASE = -26
const ATLAS_COLUMNS = 16
const GLYPH_SIZE = 40
const SYMBOLS = [
  '0110010110010100',
  '0xABCDEF12345678',
  '{}[]<>+-*/()&|=!',
  'xzijkmnpvrstab_?',
  'if (x > 0) x--;',
  'for i in data:',
  'const n = 0xff;',
  'y = x ** 2',
  'let v = a && b;',
  'x = (n << 2)',
  'a.map(x => x+1)',
  'sum(range(16))',
  'n = 0b11010011',
  'return x % 2;',
  'len(data) > 0',
  'x ^= 0x7f;',
]

function createAtlas(gl: WebGL2RenderingContext) {
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = ATLAS_COLUMNS * GLYPH_SIZE
  const ctx = atlas.getContext('2d')
  if (!ctx) return null
  ctx.font = 'bold 34px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  SYMBOLS.forEach((text, row) => {
    for (let i = 0; i < Math.min(text.length, ATLAS_COLUMNS); i++) {
      ctx.fillText(text.charAt(i), (i + 0.5) * GLYPH_SIZE, (row + 0.53) * GLYPH_SIZE)
    }
  })
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

function smooth(a: number, b: number, value: number) {
  const x = Math.max(0, Math.min(1, (value - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

function avenue(z: number) {
  return Math.sin(z * 0.056) * 3.8
}

function geometry(compact: boolean) {
  let seed = 0x152a
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Две записи vec4 на объём. Сначала дальние ряды для полупрозрачных фасадов.
  const data = []
  const lanes = compact ? 4 : 7
  for (let row = ROWS; row >= 0; row--) {
    const z = row * ROW_DEPTH
    for (let lane = lanes - 1; lane >= 0; lane--) {
      for (const sign of [-1, 1]) {
        const w = 3 + rand() * 4.5
        const d = 3.8 + rand() * 4.3
        const x = avenue(z) + sign * (CORRIDOR + lane * 8 + w / 2 + rand() * 1.6)
        const front = z + (ROW_DEPTH - d) * rand()
        const h = 2 + rand() ** 1.5 * (lane ? 40 : 25)
        const id = rand()
        data.push(x, front, w, d, BASE, h, id, 0)
        if (h > 14 && id < 0.62) data.push(x, front + d * 0.17, w * 0.69, d * 0.66, h, h + 2 + id * 12, id, 1)
      }
    }
  }
  return new Float32Array(data)
}

function link(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  if (!program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  return program
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const device = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!device) return null
  const gl = device
  if (isSoftware(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const weak = isWeakGraphics(gl)
  const program = link(gl)
  const atlas = createAtlas(gl)
  const buffer = gl.createBuffer()
  if (!program || !atlas || !buffer) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  gl.useProgram(program)
  const location = (key: string) => gl.getUniformLocation(program, key)
  const resolution = location('resolution')
  const camera = location('camera')
  const angles = location('angles')
  const time = location('time')
  const layer = location('layer')
  const compact = weak || navigator.hardwareConcurrency <= 4 || canvas.clientWidth < 600
  const blocks = geometry(compact)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, blocks, gl.STATIC_DRAW)
  for (let attr = 0; attr < 2; attr++) {
    gl.enableVertexAttribArray(attr)
    gl.vertexAttribPointer(attr, 4, gl.FLOAT, false, 32, attr * 16)
    gl.vertexAttribDivisor(attr, 1)
  }

  let disposed = false
  let pixelBudget = weak ? LOW_PIXELS : compact ? COMPACT_PIXELS : MAX_PIXELS
  let lastTime = 0
  let slowFrames = 0

  let isStale = false

  // Смена размера стирает холст, поэтому ждёт отрисовки: иначе мелькает пустой кадр
  function resize() {
    isStale = true
  }

  function fit() {
    isStale = false
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(pixelBudget / (width * height)))
    const w = Math.max(1, Math.round(width * ratio))
    const h = Math.max(1, Math.round(height * ratio))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.uniform2f(resolution, w, h)
  }

  function draw(t: number, measure = true) {
    if (disposed || gl.isContextLost()) return
    // Панель браузера выезжает и меняет размер холста: эти кадры медленные не из-за видеокарты
    slowFrames = measure && !isStale && (t - lastTime) * 1000 > SLOW_FRAME_MS ? slowFrames + 1 : 0
    lastTime = t
    if (slowFrames >= SLOW_FRAME_LIMIT && pixelBudget > LOW_PIXELS) {
      pixelBudget = pixelBudget > COMPACT_PIXELS ? COMPACT_PIXELS : LOW_PIXELS
      slowFrames = 0
      isStale = true
    }
    if (isStale) fit()
    const rise = smooth(3.35, 5.62, t)
    const flight = smooth(1.05, 5.92, t)
    const z = -6 + 91 * flight
    const x = avenue(z)
    const yaw = Math.atan2(avenue(z + 12) - x, 12) + 0.21 * rise
    const pitch = 0.17 - 0.15 * smooth(1, 3.5, t) - 0.44 * rise
    const roll = 0.046 * Math.sin(z * 0.056) * (1 - rise)
    gl.uniform3f(camera, x, 1 + 34 * rise, z)
    gl.uniform3f(angles, yaw, pitch, roll)
    gl.uniform1f(time, t)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform1i(layer, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.enable(gl.DEPTH_TEST)
    gl.uniform1i(layer, 1)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, blocks.length / 8)
    gl.disable(gl.DEPTH_TEST)
    gl.uniform1i(layer, 2)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }

  // Одно чтение после всей очереди прогрева: не блокируем CPU между последовательными кадрами
  function rehearse() {
    for (const seconds of REHEARSAL) draw(seconds, false)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  }

  function dispose() {
    if (disposed) return
    disposed = true
    gl.deleteTexture(atlas)
    gl.deleteBuffer(buffer)
    gl.useProgram(null)
    gl.deleteProgram(program)
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  fit()
  return { resize, draw, rehearse, dispose, weak }
}
