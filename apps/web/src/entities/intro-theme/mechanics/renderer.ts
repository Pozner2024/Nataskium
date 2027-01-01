import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { isWeakGraphics } from '../stage/weakGraphics'
import { loadImage } from '../stage/loadImage'
import { withTimeout } from '../withTimeout'
import backdropUrl from './lab.webp'
import { type Camera, type Vec3, cameraAt, cameraMatrix, project } from './camera'
import { LAMP_BASE_Y, type MechanicsPart, SWITCH_Y, VERTEX_SIZE, buildParts } from './mesh'
import { BUTTON, CRADLE, LAMP, LEVER, MECHANICS_SETTLED_SECONDS, PIN, RAMP, ROLLER_RADIUS, type MechanicsState, bobCenter, cradleX, stateAt } from './motion'
import { DEPTH_FRAGMENT, GLASS_FRAGMENT, GLOW_FRAGMENT, ROOM_FRAGMENT, SCENE_FRAGMENT, SCENE_VERTEX, SCREEN_VERTEX } from './shaders'

export { EVENTS, INTRO_REST, MECHANICS_INTRO_SECONDS, MECHANICS_SETTLED_SECONDS, SWING_EVENTS, SWING_SECONDS, otherRest, stateAt, swingAt } from './motion'

// Уровни качества: площадь кадра и размер карт теней. Слабое устройство спускается по ним во время интро
const QUALITY = [
  { pixels: 1_600_000, shadow: 1024, detail: 1 },
  { pixels: 560_000, shadow: 1024, detail: 0.5 },
  { pixels: 210_000, shadow: 512, detail: 0 },
]
const LOWEST_QUALITY = QUALITY.length - 1
const MAX_DPR = 2
const ROLLER_INDEX = CRADLE.count

const KEY_UNIT = 0
const LAMP_UNIT = 1
const REFLECTION_UNIT = 2
const BACKDROP_UNIT = 3

// Поворот вокруг z (против часовой) и перенос
function place(angle: number, x: number, y: number): number[] {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x, y, 0, 1]
}

const IDENTITY = place(0, 0, 0)

function lookFrom(eye: Vec3, forward: Vec3): Pick<Camera, 'right' | 'up'> & { offset: (axis: Vec3) => number } {
  const right: Vec3 = [-forward[2], 0, forward[0]]
  const length = Math.hypot(...right)
  right[0] /= length
  right[2] /= length
  const up: Vec3 = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ]
  return { right, up, offset: (axis) => -(axis[0] * eye[0] + axis[1] * eye[1] + axis[2] * eye[2]) }
}

function unit([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z)
  return [x / length, y / length, z / length]
}

// Верхний свет: параллельные лучи, направление то же, что KEY в шейдере
function keyMatrix(): number[] {
  const forward = unit([0.42, -0.86, -0.52])
  const span = 5.6
  const depth = 11
  const eye: Vec3 = [0, 2, 0]
  const { right, up, offset } = lookFrom(eye, forward)
  const rows = [
    [...right.map((v) => v / span), offset(right) / span],
    [...up.map((v) => v / span), offset(up) / span],
    [...forward.map((v) => v / depth), offset(forward) / depth],
    [0, 0, 0, 1],
  ]
  return [0, 1, 2, 3].flatMap((column) => rows.map((row) => row[column] ?? 0))
}

function lampMatrix(): number[] {
  const eye: Vec3 = [LAMP.x, LAMP.y, 0]
  const forward = unit([4, -2.8, -0.3])
  const { right, up } = lookFrom(eye, forward)
  return cameraMatrix({ eye, forward, right, up, tangent: [1.5, 1.5] })
}

function createPrograms(gl: WebGL2RenderingContext) {
  const sources = {
    room: [SCREEN_VERTEX, ROOM_FRAGMENT],
    scene: [SCENE_VERTEX, SCENE_FRAGMENT],
    glass: [SCENE_VERTEX, GLASS_FRAGMENT],
    depth: [SCENE_VERTEX, DEPTH_FRAGMENT],
    glow: [SCREEN_VERTEX, GLOW_FRAGMENT],
  } as const
  const names = Object.keys(sources) as (keyof typeof sources)[]
  const programs = {} as Record<keyof typeof sources, WebGLProgram>
  const shaders: WebGLShader[] = []
  try {
    // Сначала отправляем всю очередь компиляции и линковки, затем читаем результат.
    for (const name of names) {
      const program = gl.createProgram()
      if (!program) throw new Error('Mechanics program is unavailable')
      programs[name] = program
      const [vertex, fragment] = sources[name]
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)
        if (!shader) throw new Error('Mechanics shader is unavailable')
        shaders.push(shader)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(program, shader)
      }
      gl.linkProgram(program)
    }
    for (const name of names) {
      const program = programs[name]
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) continue
      const reason = [gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader)) ?? []].join('\n')
      throw new Error(`Mechanics shader failed (${name}): ${reason}`)
    }
    return programs
  } catch (error) {
    for (const program of Object.values(programs)) gl.deleteProgram(program)
    throw error
  } finally {
    for (const shader of shaders) gl.deleteShader(shader)
  }
}

type Uniforms = (name: string) => WebGLUniformLocation | null

export function createMechanicsRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, antialias: true, alpha: false })
  if (!context) return null
  const gl = context
  if (isSoftware(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const weak = isWeakGraphics(gl)

  const programs = createPrograms(gl)
  const locations = new Map<string, WebGLUniformLocation | null>()
  let current: keyof typeof programs = 'room'
  const uniform: Uniforms = (name) => {
    const key = `${current}.${name}`
    if (!locations.has(key)) locations.set(key, gl.getUniformLocation(programs[current], name))
    return locations.get(key) ?? null
  }
  function use(name: keyof typeof programs) {
    current = name
    gl.useProgram(programs[name])
  }

  const parts = buildParts()
  const ranges = {} as Record<MechanicsPart, [number, number]>
  const vertices: number[] = []
  for (const [name, data] of Object.entries(parts) as [MechanicsPart, number[]][]) {
    ranges[name] = [vertices.length / VERTEX_SIZE, data.length / VERTEX_SIZE]
    for (const value of data) vertices.push(value)
  }
  const geometry = gl.createVertexArray()
  const empty = gl.createVertexArray()
  const buffer = gl.createBuffer()
  gl.bindVertexArray(geometry)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
  for (const [index, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 1, 6]] as const) {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, VERTEX_SIZE * 4, offset * 4)
  }

  function createTarget(unitIndex: number, attachment: number) {
    gl.activeTexture(gl.TEXTURE0 + unitIndex)
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    const framebuffer = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { texture, framebuffer, unit: unitIndex }
  }

  const keyTarget = createTarget(KEY_UNIT, gl.DEPTH_ATTACHMENT)
  const lampTarget = createTarget(LAMP_UNIT, gl.DEPTH_ATTACHMENT)
  const reflection = createTarget(REFLECTION_UNIT, gl.COLOR_ATTACHMENT0)
  const backdropTexture = gl.createTexture()
  const backdropController = new AbortController()
  let backdropReady = false
  if (backdropTexture) {
    gl.activeTexture(gl.TEXTURE0 + BACKDROP_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, backdropTexture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
  }
  const reflectionDepth = gl.createRenderbuffer()
  gl.bindRenderbuffer(gl.RENDERBUFFER, reflectionDepth)
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflection.framebuffer)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, reflectionDepth)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  const keyView = keyMatrix()
  const lampView = lampMatrix()
  const strip = [SWITCH_Y, LAMP_BASE_Y - 0.08] as const

  const settledQuality = weak ? 1 : 0
  let quality = settledQuality
  // Уровень, найденный во время интро: на нём же идут ходы маятника
  let movingQuality = settledQuality
  let shadowSize = 0
  let disposed = false
  let lastTime = MECHANICS_SETTLED_SECONDS
  let lastState = stateAt(MECHANICS_SETTLED_SECONDS)
  let hasFrame = false
  let isOddFrame = false

  async function prepareBackdrop() {
    if (!backdropTexture) return
    try {
      const image = await withTimeout(loadImage(backdropUrl, backdropController.signal))
      if (disposed || gl.isContextLost()) return
      gl.activeTexture(gl.TEXTURE0 + BACKDROP_UNIT)
      gl.bindTexture(gl.TEXTURE_2D, backdropTexture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.generateMipmap(gl.TEXTURE_2D)
      backdropReady = true
    } catch {
      // Неудачная загрузка фона не блокирует само задание.
    } finally {
      backdropController.abort()
    }
  }

  function sizeShadows(size: number) {
    if (size === shadowSize) return
    shadowSize = size
    isOddFrame = false
    for (const target of [keyTarget, lampTarget]) {
      gl.activeTexture(gl.TEXTURE0 + target.unit)
      gl.bindTexture(gl.TEXTURE_2D, target.texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    }
  }

  type Placement = { part: MechanicsPart; model: number[]; self?: number }

  function placements(state: MechanicsState): { moving: Placement[]; spheres: number[]; lamp: number; rise: number } {
    const spheres = state.bobs.flatMap((angle, index) => {
      const { x, y } = bobCenter(index, angle)
      return [x, y, 0, CRADLE.radius]
    })
    spheres.push(state.roller.x, state.roller.y, 0, ROLLER_RADIUS)
    const lift = state.pin
    const pinX = RAMP.x + PIN.distance * Math.cos(RAMP.angle) + lift * Math.sin(RAMP.angle)
    const pinY = RAMP.y - PIN.distance * Math.sin(RAMP.angle) + lift * Math.cos(RAMP.angle)
    return {
      spheres,
      lamp: state.lamp,
      rise: state.rise,
      moving: [
        { part: 'fixed', model: IDENTITY },
        { part: 'lever', model: place(-state.lever, LEVER.x, LEVER.y) },
        { part: 'pin', model: place(-RAMP.angle, pinX, pinY) },
        { part: 'button', model: place(0, BUTTON.direction.x * state.button, BUTTON.direction.y * state.button) },
        { part: 'roller', model: place(-state.roller.angle, state.roller.x, state.roller.y), self: ROLLER_INDEX },
        ...state.bobs.map((angle, index): Placement => ({ part: 'bob', model: place(angle, cradleX(index), CRADLE.pivotY), self: index })),
      ],
    }
  }

  function drawParts(list: Placement[]) {
    for (const { part, model, self = -1 } of list) {
      gl.uniformMatrix4fv(uniform('model'), false, model)
      gl.uniform1i(uniform('self'), self)
      gl.drawArrays(gl.TRIANGLES, ...ranges[part])
    }
  }

  // Общие для всех проходов величины
  function setLight(eye: Vec3, spheres: number[], lamp: number) {
    gl.uniform3f(uniform('eye'), ...eye)
    gl.uniformMatrix4fv(uniform('keyView'), false, keyView)
    gl.uniformMatrix4fv(uniform('lampView'), false, lampView)
    gl.uniform1i(uniform('keyMap'), KEY_UNIT)
    gl.uniform1i(uniform('lampMap'), LAMP_UNIT)
    gl.uniform3f(uniform('lampAt'), LAMP.x, LAMP.y, 0)
    gl.uniform1f(uniform('lamp'), lamp)
    gl.uniform4fv(uniform('spheres'), spheres)
    gl.uniform1f(uniform('detail'), QUALITY[quality]!.detail)
  }

  function drawShadow(target: typeof keyTarget, view: number[], list: Placement[]) {
    gl.activeTexture(gl.TEXTURE0 + target.unit)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.drawBuffers([gl.NONE])
    gl.viewport(0, 0, shadowSize, shadowSize)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniformMatrix4fv(uniform('view'), false, view)
    drawParts(list)
    gl.bindTexture(gl.TEXTURE_2D, target.texture)
  }

  function drawScene(view: number[], eye: Vec3, scene: ReturnType<typeof placements>, mirrored: boolean, height: number, tangent: number) {
    use('scene')
    setLight(eye, scene.spheres, scene.lamp)
    gl.uniformMatrix4fv(uniform('view'), false, view)
    gl.uniform1f(uniform('mirror'), mirrored ? -1 : 1)
    gl.uniform1i(uniform('reflected'), mirrored ? 1 : 0)
    // Отражение размыто: тени на самих предметах в нём не видны
    if (mirrored) gl.uniform1f(uniform('detail'), -1)
    gl.uniform1f(uniform('pixel'), (2 * tangent) / height)
    gl.uniform1f(uniform('rise'), scene.rise)
    gl.uniform2f(uniform('strip'), ...strip)
    drawParts(scene.moving)
  }

  function renderMaps(scene: ReturnType<typeof placements>, view: number[], eye: Vec3, tangent: number) {
    use('depth')
    gl.uniform1f(uniform('mirror'), 1)
    drawShadow(keyTarget, keyView, scene.moving)
    if (scene.lamp > 0) drawShadow(lampTarget, lampView, scene.moving)

    gl.bindFramebuffer(gl.FRAMEBUFFER, reflection.framebuffer)
    gl.viewport(0, 0, Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2))
    gl.clearColor(0, 0, 0, 0)
    gl.activeTexture(gl.TEXTURE0 + REFLECTION_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    drawScene(view, [eye[0], -eye[1], eye[2]], scene, true, canvas.height / 2, tangent)
    gl.bindTexture(gl.TEXTURE_2D, reflection.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  // Время задаёт камеру, состояние — положение механизмов
  function render(time: number, state: MechanicsState, forceMaps = false) {
    if (disposed || gl.isContextLost()) return
    lastTime = time
    lastState = state
    hasFrame = true
    const { width, height } = canvas
    const camera = cameraAt(time, width / height)
    const view = cameraMatrix(camera)
    const scene = placements(state)
    const { eye, right, up, forward, tangent } = camera
    sizeShadows(QUALITY[quality]!.shadow)

    gl.bindVertexArray(geometry)
    gl.enable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    // На слабом устройстве тени и отражение в полу обновляются через кадр
    isOddFrame = !isOddFrame
    if (forceMaps || quality === 0 || isOddFrame) renderMaps(scene, view, eye, tangent[1])

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.bindVertexArray(empty)
    gl.disable(gl.DEPTH_TEST)
    use('room')
    setLight(eye, scene.spheres, scene.lamp)
    gl.uniform3f(uniform('right'), ...right)
    gl.uniform3f(uniform('upward'), ...up)
    gl.uniform3f(uniform('forward'), ...forward)
    gl.uniform2f(uniform('tangent'), ...tangent)
    gl.uniform1i(uniform('reflection'), REFLECTION_UNIT)
    gl.uniform1i(uniform('backdrop'), backdropTexture ? BACKDROP_UNIT : REFLECTION_UNIT)
    gl.uniform1i(uniform('backdropReady'), backdropReady ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindVertexArray(geometry)
    gl.enable(gl.DEPTH_TEST)
    drawScene(view, eye, scene, false, height, tangent[1])

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    use('glass')
    setLight(eye, scene.spheres, scene.lamp)
    gl.uniformMatrix4fv(uniform('view'), false, view)
    gl.uniform1f(uniform('mirror'), 1)
    gl.uniform4f(uniform('ramp'), RAMP.x, RAMP.y, Math.sin(RAMP.angle), Math.cos(RAMP.angle))
    gl.uniform2f(uniform('slab'), RAMP.thickness, RAMP.halfWidth)
    drawParts([{ part: 'slab', model: IDENTITY }, { part: 'globe', model: IDENTITY }])

    if (scene.lamp > 0) {
      gl.bindVertexArray(empty)
      gl.disable(gl.DEPTH_TEST)
      gl.blendFunc(gl.ONE, gl.ONE)
      use('glow')
      const lampAt: Vec3 = [LAMP.x, LAMP.y, 0]
      const centre = project(camera, lampAt)
      gl.uniform2f(uniform('centre'), centre.x, centre.y)
      gl.uniform2f(uniform('tangent'), ...tangent)
      gl.uniform1f(uniform('range'), Math.hypot(lampAt[0] - eye[0], lampAt[1] - eye[1], lampAt[2] - eye[2]))
      gl.uniform1f(uniform('lamp'), scene.lamp)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }

  function resize(isDrawn = true) {
    if (disposed || gl.isContextLost()) return
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(QUALITY[quality]!.pixels / (width * height)))
    const bufferWidth = Math.max(1, Math.round(width * ratio))
    const bufferHeight = Math.max(1, Math.round(height * ratio))
    if (canvas.width === bufferWidth && canvas.height === bufferHeight && hasFrame) return
    canvas.width = bufferWidth
    canvas.height = bufferHeight
    const halfWidth = Math.ceil(bufferWidth / 2)
    const halfHeight = Math.ceil(bufferHeight / 2)
    gl.activeTexture(gl.TEXTURE0 + REFLECTION_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, reflection.texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, halfWidth, halfHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindRenderbuffer(gl.RENDERBUFFER, reflectionDepth)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, halfWidth, halfHeight)
    // Новый буфер отражения пуст: следующий кадр обязан его заполнить
    isOddFrame = false
    if (isDrawn) render(lastTime, lastState)
  }

  function setQuality(level: number) {
    if (level === quality) return
    quality = level
    resize(false)
  }

  // Устройство не успевает: следующий кадр рисуется мельче
  function lowerQuality(isVerySlow: boolean) {
    movingQuality = isVerySlow ? LOWEST_QUALITY : Math.min(LOWEST_QUALITY, movingQuality + 1)
    setQuality(movingQuality)
  }

  function renderMoving(time: number, state: MechanicsState, forceMaps = false) {
    setQuality(movingQuality)
    render(time, state, forceMaps)
  }

  // Неподвижный кадр: максимально доступное качество, все карты соответствуют новому положению
  function renderSettled(state: MechanicsState) {
    setQuality(settledQuality)
    render(MECHANICS_SETTLED_SECONDS, state, true)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    backdropController.abort()
    if (gl.isContextLost()) return
    gl.deleteTexture(backdropTexture)
    for (const { texture, framebuffer } of [keyTarget, lampTarget, reflection]) {
      gl.deleteTexture(texture)
      gl.deleteFramebuffer(framebuffer)
    }
    gl.deleteRenderbuffer(reflectionDepth)
    gl.deleteBuffer(buffer)
    gl.deleteVertexArray(geometry)
    gl.deleteVertexArray(empty)
    for (const program of Object.values(programs)) gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  resize(false)
  return { ready: prepareBackdrop(), renderMoving, renderSettled, resize, lowerQuality, dispose }
}
