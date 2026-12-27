// Сцена на WebGL2: комната, часы и песок. Песок любой эпохи — один вызов отрисовки точек
import { STRIDE, type Baked } from './bake'
import { HALF_FOV_TAN, type Camera } from './camera'
import { frameMesh, glassMesh, type Mesh } from './hourglass'
import { ROOM_FRAGMENT, ROOM_VERTEX, SAND_FRAGMENT, SAND_VERTEX, SOLID_FRAGMENT, SOLID_VERTEX } from './shaders'
import type { Era } from './timing'

export type Frame = {
  from: Era
  to: Era
  progress: number
  seconds: number
  // 0 — волна цела, 1 — разошлась; ширина расхода в единицах сцены
  parting: number
  partingWidth: number
  fromZ: number
  toZ: number
  // Видимость часов
  hourglass: number
  shadow: number
  camera: Camera
  sweep: number
}

const MAX_GRAIN_SHARE = 0.012
const NEAR = 0.08
const FAR = 90

type Attribute = { size: number; type: 'SHORT' | 'BYTE' | 'UNSIGNED_BYTE'; offset: number }
const GRAIN_LAYOUT: Attribute[] = [
  { size: 4, type: 'SHORT', offset: 0 },
  { size: 4, type: 'BYTE', offset: 8 },
  { size: 4, type: 'UNSIGNED_BYTE', offset: 12 },
]
const SEED_LOCATION = GRAIN_LAYOUT.length * 2

function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram()
  const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    return shader
  })
  gl.linkProgram(program)
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS)
  const reason = linked ? '' : [gl.getProgramInfoLog(program), ...shaders.map((shader) => gl.getShaderInfoLog(shader))].join('\n')
  shaders.forEach((shader) => gl.deleteShader(shader))
  if (!linked) throw new Error(`Шейдер не собран: ${reason}`)
  const names = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(program, i)!.name)
  return { program, at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) }
}

function cameraBasis({ eye, target }: Camera) {
  const forward = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]] as const
  const size = Math.hypot(...forward)
  const f = [forward[0] / size, forward[1] / size, forward[2] / size] as const
  const flat = Math.hypot(f[0], f[2])
  const r = [-f[2] / flat, 0, f[0] / flat] as const
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const
  return { f, r, u }
}

function viewProjection(camera: Camera, aspect: number): Float32Array {
  const { f, r, u } = cameraBasis(camera)
  const { eye } = camera
  const [sx, sy] = [1 / (HALF_FOV_TAN * aspect), 1 / HALF_FOV_TAN]
  const dot = (v: readonly number[]) => v[0]! * eye[0] + v[1]! * eye[1] + v[2]! * eye[2]
  const [a, b] = [(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)]
  return new Float32Array([
    sx * r[0], sy * u[0], a * f[0], f[0],
    sx * r[1], sy * u[1], a * f[1], f[1],
    sx * r[2], sy * u[2], a * f[2], f[2],
    -sx * dot(r), -sy * dot(u), -a * dot(f) + b, -dot(f),
  ])
}

export function createStage(canvas: HTMLCanvasElement, initial: Baked, antialias: boolean) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias, powerPreference: 'high-performance' })
  if (!gl) return null
  const context = gl
  const buffers: WebGLBuffer[] = []
  const arrays: WebGLVertexArrayObject[] = []
  const programs: WebGLProgram[] = []
  let isDisposed = false
  let baked = initial

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    buffers.forEach((buffer) => context.deleteBuffer(buffer))
    arrays.forEach((array) => context.deleteVertexArray(array))
    programs.forEach((program) => context.deleteProgram(program))
    context.getExtension('WEBGL_lose_context')?.loseContext()
  }

  function upload(target: number, data: BufferSource): WebGLBuffer {
    const buffer = context.createBuffer()
    buffers.push(buffer)
    context.bindBuffer(target, buffer)
    context.bufferData(target, data, context.STATIC_DRAW)
    return buffer
  }

  function array(): WebGLVertexArrayObject {
    const created = context.createVertexArray()
    arrays.push(created)
    context.bindVertexArray(created)
    return created
  }

  function build() {
    const [room, sand, solid] = ([[ROOM_VERTEX, ROOM_FRAGMENT], [SAND_VERTEX, SAND_FRAGMENT], [SOLID_VERTEX, SOLID_FRAGMENT]] as const).map(([vertex, fragment]) => {
      const created = createProgram(context, vertex, fragment)
      programs.push(created.program)
      return created
    }) as [ReturnType<typeof createProgram>, ReturnType<typeof createProgram>, ReturnType<typeof createProgram>]

    const uploadGrains = () => ({
      eras: Object.fromEntries(Object.entries(baked.grains).map(([era, { data }]) => [era, upload(context.ARRAY_BUFFER, data)])),
      seeds: upload(context.ARRAY_BUFFER, baked.seeds as Uint8Array<ArrayBuffer>),
    })
    let grains = uploadGrains()
    const pairs = new Map<string, WebGLVertexArrayObject>()
    const pair = (from: Era, to: Era) => {
      const key = `${from} ${to}`
      const existing = pairs.get(key)
      if (existing) return existing
      const created = array()
      for (const [side, era] of [from, to].entries()) {
        context.bindBuffer(context.ARRAY_BUFFER, grains.eras[era]!)
        GRAIN_LAYOUT.forEach(({ size, type, offset }, i) => {
          const location = side * GRAIN_LAYOUT.length + i
          context.enableVertexAttribArray(location)
          context.vertexAttribPointer(location, size, context[type], true, STRIDE, offset)
        })
      }
      context.bindBuffer(context.ARRAY_BUFFER, grains.seeds)
      context.enableVertexAttribArray(SEED_LOCATION)
      context.vertexAttribPointer(SEED_LOCATION, 4, context.UNSIGNED_BYTE, true, 4, 0)
      pairs.set(key, created)
      return created
    }

    const reload = () => {
      for (const buffer of [...Object.values(grains.eras), grains.seeds]) {
        context.deleteBuffer(buffer)
        buffers.splice(buffers.indexOf(buffer), 1)
      }
      for (const pairArray of pairs.values()) {
        context.deleteVertexArray(pairArray)
        arrays.splice(arrays.indexOf(pairArray), 1)
      }
      pairs.clear()
      grains = uploadGrains()
    }

    const mesh = ({ vertices, indices }: Mesh) => {
      const created = array()
      upload(context.ARRAY_BUFFER, vertices as Float32Array<ArrayBuffer>)
      upload(context.ELEMENT_ARRAY_BUFFER, indices as Uint16Array<ArrayBuffer>)
      for (const location of [0, 1]) {
        context.enableVertexAttribArray(location)
        context.vertexAttribPointer(location, 3, context.FLOAT, false, 24, location * 12)
      }
      return { array: created, count: indices.length }
    }
    return { room, sand, solid, pair, reload, glass: mesh(glassMesh()), frame: mesh(frameMesh()), empty: array() }
  }

  let parts: ReturnType<typeof build>
  try {
    parts = build()
  } catch (error) {
    dispose()
    throw error
  }
  gl.depthFunc(gl.LEQUAL)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  // share — какая часть песчинок рисуется: оставшиеся становятся крупнее, и поверхность остаётся сплошной
  function render(frame: Frame, share = 1) {
    if (isDisposed) return
    const aspect = canvas.width / canvas.height
    const { eye } = frame.camera
    const { f, r, u } = cameraBasis(frame.camera)
    const matrix = viewProjection(frame.camera, aspect)
    const [from, to] = [baked.grains[frame.from], baked.grains[frame.to]]
    const { progress } = frame
    const between = (a: number, b: number) => a + (b - a) * progress
    const { room, sand, solid, glass } = parts
    context.viewport(0, 0, canvas.width, canvas.height)
    context.clear(context.DEPTH_BUFFER_BIT)

    context.disable(context.DEPTH_TEST)
    context.disable(context.BLEND)
    context.useProgram(room.program)
    context.bindVertexArray(parts.empty)
    context.uniform3f(room.at.eye!, ...eye)
    context.uniform3f(room.at.right!, r[0] * HALF_FOV_TAN * aspect, r[1] * HALF_FOV_TAN * aspect, r[2] * HALF_FOV_TAN * aspect)
    context.uniform3f(room.at.up!, u[0] * HALF_FOV_TAN, u[1] * HALF_FOV_TAN, u[2] * HALF_FOV_TAN)
    context.uniform3f(room.at.ahead!, ...f)
    context.uniform4f(room.at.stage!, between(frame.fromZ, frame.toZ), frame.shadow, between(from.halfWidth, to.halfWidth), between(from.halfDepth, to.halfDepth))
    context.uniform2f(room.at.screen!, aspect, 1)
    context.drawArrays(context.TRIANGLES, 0, 3)

    context.enable(context.DEPTH_TEST)
    if (frame.hourglass > 0) {
      context.useProgram(solid.program)
      context.uniformMatrix4fv(solid.at.view!, false, matrix)
      context.uniform3f(solid.at.eye!, ...eye)
      context.uniform2f(solid.at.material!, 0, 1)
      context.bindVertexArray(parts.frame.array)
      context.drawElements(context.TRIANGLES, parts.frame.count, context.UNSIGNED_SHORT, 0)
    }

    const coarser = 1 / Math.sqrt(share)
    context.useProgram(sand.program)
    context.uniformMatrix4fv(sand.at.view!, false, matrix)
    context.uniform4f(sand.at.lens!, 1 / (HALF_FOV_TAN * aspect), 1 / HALF_FOV_TAN, canvas.height / 2, Math.max(4, canvas.height * MAX_GRAIN_SHARE))
    context.uniform4f(sand.at.motion!, progress, frame.seconds, frame.parting, frame.partingWidth)
    context.uniform4f(sand.at.place!, frame.fromZ, frame.toZ, from.size * coarser, to.size * coarser)
    context.uniform3f(sand.at.eye!, ...eye)
    context.uniform1f(sand.at.sweep!, frame.sweep)
    context.bindVertexArray(parts.pair(frame.from, frame.to))
    context.drawArrays(context.POINTS, 0, Math.floor(baked.count * share))

    if (frame.hourglass > 0) {
      context.enable(context.BLEND)
      context.depthMask(false)
      context.useProgram(solid.program)
      context.uniform2f(solid.at.material!, 1, frame.hourglass)
      context.bindVertexArray(glass.array)
      context.drawElements(context.TRIANGLES, glass.count, context.UNSIGNED_SHORT, 0)
      context.depthMask(true)
    }
  }

  function replace(next: Baked) {
    if (isDisposed) return
    baked = next
    parts.reload()
  }

  return { render, replace, dispose }
}
