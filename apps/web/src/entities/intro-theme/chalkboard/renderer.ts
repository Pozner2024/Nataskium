import { GRAPHICS_OPTIONS } from '../stage/device'
import { createGpu, type Gpu, type Program } from '../stage/gpu'
import type { IntroScene } from '../stage/useIntroStage'
import { camera, chalkAt, CLEAN, createDrawing, smooth } from './motion'
import { prepareMarks } from './powder'
import {
  BOARD_FRAGMENT, BOARD_VERTEX, CHALK_FRAGMENT, CHALK_VERTEX,
  DUST_FRAGMENT, DUST_VERTEX, MARK_FRAGMENT, MARK_VERTEX, shadowBounds,
} from './shaders'

const FULL = { pixels: 1920 * 1080, longest: 2048 }
const SMALL = { pixels: 750 * 1334, longest: 1440 }
const MAX_DPR = 2
const BOARD = 0
const GRAIN = 1
const SHORT = Int16Array.BYTES_PER_ELEMENT
const FLOAT = Float32Array.BYTES_PER_ELEMENT
const COMPONENTS = 3
const STRIDE = COMPONENTS * 2

export function resolution(w: number, h: number, dpr: number, scale: number, light: boolean) {
  const limits = light ? SMALL : FULL
  const factor = scale * Math.min(MAX_DPR, dpr, limits.longest / Math.max(w, h, 1), Math.sqrt(limits.pixels / Math.max(1, w * h)))
  return { width: Math.max(1, Math.round(w * factor)), height: Math.max(1, Math.round(h * factor)) }
}

function texture(gl: WebGL2RenderingContext, gpu: Gpu, unit: number, image: HTMLImageElement) {
  const target = gl.TEXTURE_2D
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(target, gpu.texture())
  gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, unit === GRAIN ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, unit === GRAIN ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  gl.generateMipmap(target)
}

function uploadPoints(gl: WebGL2RenderingContext, gpu: Gpu, data: Float32Array, fields: number) {
  const array = gpu.vertexArray()
  gl.bindVertexArray(array)
  const buffer = gpu.buffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  for (let i = 0; i < fields; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, fields * 4 * FLOAT, i * 4 * FLOAT)
  }
  const result = { array, count: data.length / (fields * 4), update(next: Float32Array) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, next, gl.STATIC_DRAW)
    result.count = next.length / (fields * 4)
  } }
  return result
}

// Первое число — количество вершин. Далее идут пары координат и нормалей, затем индексы треугольников.
function uploadChalk(gl: WebGL2RenderingContext, gpu: Gpu, model: ArrayBuffer) {
  const count = new Uint16Array(model, 0, 1)[0]!
  const vertices = new Int16Array(model, SHORT, count * STRIDE)
  const indices = new Uint16Array(model, SHORT + vertices.byteLength)
  if (!count || !indices.length || indices.length % 3) throw new Error('Повреждена модель мела')
  const array = gpu.vertexArray()
  gl.bindVertexArray(array)
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer())
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, COMPONENTS, gl.SHORT, true, STRIDE * SHORT, i * COMPONENTS * SHORT)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.buffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  return { array, count: indices.length }
}

type DrawStars = (seconds: number) => void

function prepare(gl: WebGL2RenderingContext, gpu: Gpu, board: HTMLImageElement | null, grain: HTMLImageElement, model: ArrayBuffer, light: boolean, initialAspect: number, drawStars?: DrawStars) {
  const surface = gpu.program(BOARD_VERTEX, BOARD_FRAGMENT, drawStars ? '#define SHADOW_ONLY\n' : '')
  const chalk = gpu.program(CHALK_VERTEX, CHALK_FRAGMENT)
  const trail = drawStars ? null : gpu.program(MARK_VERTEX, MARK_FRAGMENT)
  const powder = gpu.program(DUST_VERTEX, DUST_FRAGMENT)
  let aspect = initialAspect
  let points = createDrawing(aspect)
  const { marks, dust } = prepareMarks(points, light, !!trail)
  const strokes = trail ? uploadPoints(gl, gpu, marks, 1) : null
  const particles = uploadPoints(gl, gpu, dust, 2)
  const stick = uploadChalk(gl, gpu, model)
  if (board && !drawStars) texture(gl, gpu, BOARD, board)
  texture(gl, gpu, GRAIN, grain)
  const ratio = board ? board.naturalWidth / board.naturalHeight : 1
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, 0)

  function resize(w: number, h: number, scale: number) {
    const nextAspect = Math.max(1, w) / Math.max(1, h)
    if (Math.abs(nextAspect - aspect) > 0.0001) {
      aspect = nextAspect
      points = createDrawing(aspect)
      const { marks, dust } = prepareMarks(points, light, !!trail)
      strokes?.update(marks)
      particles.update(dust)
    }
    const { width, height } = resolution(w, h, window.devicePixelRatio || 1, scale, light)
    if (width !== gl.canvas.width) gl.canvas.width = width
    if (height !== gl.canvas.height) gl.canvas.height = height
    gl.viewport(0, 0, width, height)
  }

  function draw(seconds: number) {
    drawStars?.(seconds)
    const frame = camera(seconds, aspect)
    const pose = chalkAt(points, seconds)
    const width = frame.width / frame.zoom
    const height = frame.height / frame.zoom
    const x = pose.x * frame.cosine - pose.y * frame.sine + width * pose.offsetX
    const y = pose.x * frame.sine + pose.y * frame.cosine + height * pose.offsetY
    const heading = pose.heading + 0.82 * smooth(0.19, 0.47, (x - frame.x) / width)
    const boardWidth = Math.max(frame.width, frame.height * ratio)
    const cosine = Math.cos(heading)
    const sine = Math.sin(heading)
    const tiltCosine = Math.cos(pose.tilt)
    const tiltSine = Math.sin(pose.tilt)

    function use(pass: Program) {
      gl.useProgram(pass.program)
      gl.uniform4f(pass.at('view'), frame.x, frame.y, width / 2, height / 2)
      gl.uniform2f(pass.at('turn'), frame.cosine, frame.sine)
      pass.setFloat('pixels', gl.drawingBufferWidth / width)
      pass.setFloat('seconds', seconds)
      pass.setInteger('grain', GRAIN)
    }

    function position(pass: Program) {
      gl.uniform3f(pass.at('tip'), x, y, pose.visible ? pose.lift : -1)
      gl.uniform4f(pass.at('pose'), cosine, sine, tiltCosine, tiltSine)
    }

    if (drawStars) gl.clear(gl.COLOR_BUFFER_BIT)
    if (!drawStars || pose.visible) {
      gl.bindVertexArray(null)
      use(surface)
      position(surface)
      gl.uniform2f(surface.at('boardSize'), boardWidth, boardWidth / ratio)
      surface.setFloat('closeup', 0)
      surface.setInteger('board', BOARD)
      // Для прозрачного слоя фон уже нарисован в CSS: вычислять тень на всей площади нет смысла.
      if (drawStars) {
        const bounds = shadowBounds(x, y, pose.lift, cosine, sine, tiltCosine, tiltSine)
        const pixelsX = gl.drawingBufferWidth / width
        const pixelsY = gl.drawingBufferHeight / height
        const left = Math.max(0, Math.floor((bounds.left - frame.x + width / 2) * pixelsX))
        const right = Math.min(gl.drawingBufferWidth, Math.ceil((bounds.right - frame.x + width / 2) * pixelsX))
        const bottom = Math.max(0, Math.floor((height / 2 + frame.y - bounds.bottom) * pixelsY))
        const top = Math.min(gl.drawingBufferHeight, Math.ceil((height / 2 + frame.y - bounds.top) * pixelsY))
        if (right > left && top > bottom) {
          gl.enable(gl.SCISSOR_TEST)
          gl.scissor(left, bottom, right - left, top - bottom)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.disable(gl.SCISSOR_TEST)
        }
      } else gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    if (pose.count) {
      gl.enable(gl.BLEND)
      if (trail && strokes) {
        use(trail)
        gl.bindVertexArray(strokes.array)
        gl.drawArrays(gl.POINTS, 0, pose.count)
      }
      if (seconds < CLEAN) {
        use(powder)
        gl.bindVertexArray(particles.array)
        gl.drawArrays(gl.POINTS, 0, particles.count)
      }
      gl.disable(gl.BLEND)
    }
    if (!pose.visible) return
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    use(chalk)
    position(chalk)
    gl.bindVertexArray(stick.array)
    gl.drawElements(gl.TRIANGLES, stick.count, gl.UNSIGNED_SHORT, 0)
    gl.disable(gl.DEPTH_TEST)
  }

  return { resize, draw, dispose: gpu.dispose }
}

export function createChalkboard(view: HTMLCanvasElement, board: HTMLImageElement | null, grain: HTMLImageElement, model: ArrayBuffer, light: boolean, drawStars?: DrawStars): IntroScene {
  const gl = view.getContext('webgl2', { ...GRAPHICS_OPTIONS, alpha: !!drawStars, antialias: !light })
  if (!gl) throw new Error('WebGL2 недоступен')
  const gpu = createGpu(gl)
  try {
    const aspect = view.clientWidth && view.clientHeight ? view.clientWidth / view.clientHeight : 16 / 9
    return { view, ...prepare(gl, gpu, board, grain, model, light, aspect, drawStars) }
  } catch (error) {
    gpu.dispose()
    throw error
  }
}
