import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { createGpu, type Gpu, type Program } from '../stage/gpu'
import type { IntroScene } from '../stage/useIntroStage'
import { camera } from './camera'
import { STRIDE } from './mesh'
import { aperture, balanceAngle, GLASS_Z, PART_COUNT, smooth, TAU, writePose } from './motion'
import { LENS, SCREEN, SHADOW, STUDIO, SURFACE, VERTEX } from './shaders'
import type { Watch } from './watch'

const UNIT = { studio: 0, brush: 1, shadow: 2, picture: 3, depth: 4 } as const
const FULL = { pixels: 1536 * 960, longest: 1920, shadow: 2048 }
const SMALL = { pixels: 720 * 1440, longest: 1536, shadow: 1024 }
const MAP_SIZE = 256
const ENV_WIDTH = 512
const ENV_HEIGHT = 256
const MAX_DPR = 2
const ATTRIBUTES = [3, 3, 2, 2]
const FLOAT = Float32Array.BYTES_PER_ELEMENT
const INDEX = Uint32Array.BYTES_PER_ELEMENT

export function resolution(w: number, h: number, dpr: number, scale: number, light: boolean) {
  const limits = light ? SMALL : FULL
  const factor = scale * Math.min(MAX_DPR, dpr, limits.longest / Math.max(w, h, 1), Math.sqrt(limits.pixels / Math.max(1, w * h)))
  return { width: Math.max(1, Math.round(w * factor)), height: Math.max(1, Math.round(h * factor)) }
}

// Два канала отклонения нормали: продольная шлифовка и мелкое зерно.
function brushMap() {
  const data = new Uint8Array(MAP_SIZE * MAP_SIZE * 2)
  let seed = 13471
  function noise() {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 24) - 128
  }
  for (let y = 0; y < MAP_SIZE; y++) {
    const line = noise() * 0.61
    for (let x = 0; x < MAP_SIZE; x++) {
      const i = (y * MAP_SIZE + x) * 2
      data[i] = 128 + line + 0.39 * noise()
      data[i + 1] = 128 + noise()
    }
  }
  return data
}

function upload(gl: WebGL2RenderingContext, gpu: Gpu, { vertices, indices }: Watch) {
  const vao = gpu.vertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer())
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.buffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  let offset = 0
  ATTRIBUTES.forEach((size, index) => {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, STRIDE * FLOAT, offset * FLOAT)
    offset += size
  })
  gl.bindVertexArray(null)
  return vao
}

function createTargets(gl: WebGL2RenderingContext, gpu: Gpu, shadowSize: number) {
  const target = gl.TEXTURE_2D
  function bind(unit: number, texture: WebGLTexture | null) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(target, texture)
  }

  function texture(unit: number, repeat = false) {
    const image = gpu.texture()
    bind(unit, image)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    return image
  }

  function framebuffer(image: WebGLTexture, attachment: number = gl.COLOR_ATTACHMENT0) {
    const fbo = gpu.framebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, target, image, 0)
    return fbo
  }

  function mipmaps() {
    gl.generateMipmap(target)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  function complete() {
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала буфер кадра')
  }

  const studio = texture(UNIT.studio, true)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(target, 0, gl.RGBA8, ENV_WIDTH, ENV_HEIGHT, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  framebuffer(studio)
  complete()
  gl.viewport(0, 0, ENV_WIDTH, ENV_HEIGHT)
  gl.useProgram(gpu.program(SCREEN, STUDIO).program)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  mipmaps()
  texture(UNIT.brush, true)
  gl.texImage2D(target, 0, gl.RG8, MAP_SIZE, MAP_SIZE, 0, gl.RG, gl.UNSIGNED_BYTE, brushMap())
  mipmaps()
  const shadow = texture(UNIT.shadow)
  gl.texImage2D(target, 0, gl.DEPTH_COMPONENT24, shadowSize, shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
  gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  const shadows = framebuffer(shadow, gl.DEPTH_ATTACHMENT)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  complete()
  const picture = texture(UNIT.picture)
  const scene = framebuffer(picture)
  const depth = texture(UNIT.depth)
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, target, depth, 0)

  function size(width: number, height: number) {
    bind(UNIT.picture, picture)
    gl.texImage2D(target, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    bind(UNIT.depth, depth)
    gl.texImage2D(target, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene)
    complete()
  }

  function develop(blur: boolean) {
    bind(UNIT.picture, picture)
    if (blur) mipmaps()
    else gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  }

  return { size, shadows, scene, develop }
}

type Camera = ReturnType<typeof camera>

function aim(gl: WebGL2RenderingContext, program: Program, c: Camera) {
  const { fx, fy, fz, roll } = c
  const x = -fz * Math.cos(roll)
  const y = fz * Math.sin(roll)
  const z = fx * Math.cos(roll) - fy * Math.sin(roll)
  const norm = Math.hypot(x, y, z)
  const rx = x / norm
  const ry = y / norm
  const rz = z / norm
  gl.uniformMatrix3fv(program.at('basis'), false, [
    rx, ry, rz, ry * fz - rz * fy, rz * fx - rx * fz, rx * fy - ry * fx, fx, fy, fz,
  ])
  gl.uniform3f(program.at('eye'), c.x, c.y, c.z)
  gl.uniform4f(program.at('lens'), c.halfWidth, c.halfHeight, c.focus, c.blur)
}

function start(gl: WebGL2RenderingContext, gpu: Gpu, model: Watch, light: boolean) {
  const shadowSize = (light ? SMALL : FULL).shadow
  const flags = light ? '#define LIGHTWEIGHT\n' : ''
  const surface = gpu.program(VERTEX, SURFACE, flags)
  const sun = gpu.program(VERTEX, SHADOW, '#define SHADOW\n')
  const optics = gpu.program(SCREEN, LENS, flags)
  const vao = upload(gl, gpu, model)
  const batches = model.batches
  const targets = createTargets(gl, gpu, shadowSize)
  const pose = new Float32Array(4 * PART_COUNT)
  gl.useProgram(surface.program)
  surface.setInteger('studio', UNIT.studio)
  surface.setInteger('brushing', UNIT.brush)
  surface.setInteger('shadowMap', UNIT.shadow)
  gl.useProgram(optics.program)
  optics.setInteger('image', UNIT.picture)
  optics.setInteger('depths', UNIT.depth)
  optics.setInteger('studio', UNIT.studio)
  optics.setFloat('glassZ', GLASS_Z)
  gl.clearColor(0.048, 0.055, 0.063, 1)
  let sharp = true
  let minimal = false
  let sized = false

  function resize(w: number, h: number, scale: number, blur = true) {
    sharp = blur
    minimal = scale <= 0.5
    const { width, height } = resolution(w, h, window.devicePixelRatio || 1, scale, light)
    if (sized && width === gl.canvas.width && height === gl.canvas.height) return
    gl.canvas.width = width
    gl.canvas.height = height
    targets.size(width, height)
    sized = true
  }

  function drawModel(program: Program, frame: Camera, t: number) {
    gl.useProgram(program.program)
    gl.uniform4fv(program.at('pose[0]'), pose)
    gl.uniform3f(program.at('windowOfLight'), frame.x + frame.fx * frame.focus, frame.y + frame.fy * frame.focus, Math.min(20, 4.7 + frame.focus * 0.62))
    program.setFloat('wind', balanceAngle(t))
    if (program === surface) {
      aim(gl, program, frame)
      program.setFloat('opening', aperture(t))
      program.setFloat('shadowStep', minimal ? 0 : 1.35 / shadowSize)
    }
    for (const { first, count, instances } of batches) {
      program.setFloat('instanceStep', instances === 1 ? 0 : TAU / instances)
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * INDEX, instances)
    }
  }

  function draw(seconds: number) {
    const width = gl.drawingBufferWidth
    const height = gl.drawingBufferHeight
    const frame = camera(seconds, width / height)
    writePose(pose, seconds)
    gl.enable(gl.DEPTH_TEST)
    gl.bindVertexArray(vao)
    if (!minimal) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.shadows)
      gl.viewport(0, 0, shadowSize, shadowSize)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      drawModel(sun, frame, seconds)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.scene)
    gl.viewport(0, 0, width, height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    drawModel(surface, frame, seconds)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindVertexArray(null)
    targets.develop(sharp)
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(optics.program)
    aim(gl, optics, frame)
    gl.uniform2f(optics.at('size'), width, height)
    optics.setFloat('glass', smooth(GLASS_Z, GLASS_Z + 1.35, frame.z))
    optics.setFloat('blur', sharp ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return { resize, draw, dispose: gpu.dispose }
}

export function createEngine(view: HTMLCanvasElement, model: Watch, light: boolean): IntroScene {
  const gl = view.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: false, alpha: true })
  if (!gl) throw new Error('WebGL2 недоступен')
  const gpu = createGpu(gl)
  try {
    if (isSoftware(gl)) throw new Error('Нет аппаратного ускорения')
    return { view, ...start(gl, gpu, model, light) }
  } catch (error) {
    gpu.dispose()
    throw error
  }
}
