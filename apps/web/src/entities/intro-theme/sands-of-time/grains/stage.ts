// Сборка кадра на видеокарте: дюны, часы и песок
import { cameraAt, HALF_WIDTH, type View } from './camera'
import { diveCamera, HOURGLASS_STRIDE, hourglassBody, hourglassGlass, type Mesh } from './hourglass'
import { GRAIN_STRIDE } from './route'
import { momentAt, ROUTE_STARTS, SMOKE } from './score'
import * as shaders from './shaders'
import { farDunes, GROUND, nearDunes, type Grid } from './terrain'

// Кадр: половины ширины и высоты на единице расстояния, сдвиги взгляда
export type Lens = { halfWidth: number; halfHeight: number; rise: number; side: number }
// plate — кадр, под который снят фон: с запасом по краям на движение камеры
export type Framing = { frame: Lens; plate: Lens; top: number }

export const LANDSCAPE: Framing = {
  frame: { halfWidth: HALF_WIDTH, halfHeight: (HALF_WIDTH * 9) / 16, rise: 0, side: 0 },
  plate: { halfWidth: 0.59, halfHeight: (0.59 * 1053) / 1800, rise: -0.01, side: 0 },
  top: 16,
}
export const PORTRAIT: Framing = {
  frame: { halfWidth: 0.385, halfHeight: (0.385 * 19.5) / 9, rise: 0.12, side: 0 },
  plate: { halfWidth: 0.42, halfHeight: (0.42 * 1938) / 920, rise: 0.12, side: 0 },
  top: 34,
}

// Пока камера едет, край второго снимка виден в кадре: он растушёван, чтобы на дюнах не было ступенек
const EDGE_FEATHER = 0.22

// При таком числе песчинок и таком объективе подобрана плотность облака
const REFERENCE_GRAINS = 401_377
const REFERENCE_FOCAL = 960 / (2 * HALF_WIDTH)
const SOFT = 2
const HAZE = 6.6
const STREAM_GRAINS = 4600
const SAMPLES = 4
const SMOKE_GAIN = 6
const LOCOMOTIVE_ROUTE = ROUTE_STARTS.length - 1
// Для тени хватает части песчинок: карта маленькая и мягкая
const SHADE = { width: 256, height: 192, grains: 45_000, radius: 2, density: 1.6 }

type Program = { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }
type Weather = { seconds: number; wind: number }
type Shot = { texture: WebGLTexture; view: View; lens: Lens }
type Target = { frame: WebGLFramebuffer; textures: WebGLTexture[]; width: number; height: number }

// Как object-fit: cover: лишнее уходит за край, пропорции не меняются
export function coverLens(lens: Lens, aspect: number): Lens {
  const natural = lens.halfWidth / lens.halfHeight
  return aspect > natural
    ? { ...lens, halfHeight: lens.halfWidth / aspect }
    : { ...lens, halfWidth: lens.halfHeight * aspect }
}

// Снимки дюн: у часов, в начале и в конце наезда на постройки. Последний — он же фон игры
export type Plates = { clock: TexImageSource; scene: TexImageSource; end: TexImageSource }

// Второй снимок проступает раньше, чем камера доедет: на первом не видно песка за гребнями
function reveal(dolly: number): number {
  const part = Math.min(1, dolly / 0.4)
  return part * part * (3 - 2 * part)
}

export function createStage(canvas: HTMLCanvasElement, plates: Plates, framing: Framing) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!context) return null
  const gl = context
  // Без сложения дробных яркостей облако песка не собрать
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const garbage: (() => void)[] = []
  let isDisposed = false

  function dispose() {
    if (isDisposed) return
    isDisposed = true
    release()
    garbage.forEach((free) => free())
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  function createProgram(vertex: string, fragment: string): Program {
    const program = gl.createProgram()
    const parts = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      return shader
    })
    gl.linkProgram(program)
    const isLinked = gl.getProgramParameter(program, gl.LINK_STATUS)
    const reason = isLinked ? '' : [gl.getProgramInfoLog(program), ...parts.map((shader) => gl.getShaderInfoLog(shader))].join('\n')
    parts.forEach((shader) => gl.deleteShader(shader))
    garbage.push(() => gl.deleteProgram(program))
    if (!isLinked) throw new Error(`Шейдер не собран: ${reason}`)
    const names = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(program, i)!.name)
    return { program, at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) }
  }

  function createArray(): WebGLVertexArrayObject {
    const array = gl.createVertexArray()
    garbage.push(() => gl.deleteVertexArray(array))
    gl.bindVertexArray(array)
    return array
  }

  function upload(target: number, data: BufferSource): WebGLBuffer {
    const buffer = gl.createBuffer()
    garbage.push(() => gl.deleteBuffer(buffer))
    gl.bindBuffer(target, buffer)
    gl.bufferData(target, data, gl.STATIC_DRAW)
    return buffer
  }

  function uploadMesh({ vertices, indices }: Mesh) {
    const array = createArray()
    upload(gl.ARRAY_BUFFER, vertices as Float32Array<ArrayBuffer>)
    upload(gl.ELEMENT_ARRAY_BUFFER, indices as Uint32Array<ArrayBuffer>)
    for (const [location, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]] as const) {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, HOURGLASS_STRIDE, offset)
    }
    return { array, count: indices.length }
  }

  function uploadGrid({ points, indices }: Grid) {
    const array = createArray()
    upload(gl.ARRAY_BUFFER, points as Float32Array<ArrayBuffer>)
    upload(gl.ELEMENT_ARRAY_BUFFER, indices as Uint32Array<ArrayBuffer>)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    return { array, count: indices.length }
  }

  function createTexture(width: number, height: number, internal: number, format: number, type: number): WebGLTexture {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, null)
    smooth()
    return texture
  }

  function smooth() {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  function createTarget(width: number, height: number, textures: WebGLTexture[]): Target {
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    textures.forEach((texture, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0))
    gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не умеет складывать дробные яркости')
    return { frame, textures, width, height }
  }

  function createShadeMap(): Target {
    const map = createTarget(SHADE.width, SHADE.height, [createTexture(SHADE.width, SHADE.height, gl.R16F, gl.RED, gl.HALF_FLOAT)])
    garbage.push(() => {
      gl.deleteFramebuffer(map.frame)
      map.textures.forEach((texture) => gl.deleteTexture(texture))
    })
    return map
  }

  function createSmoothed(width: number, height: number) {
    const frame = gl.createFramebuffer()
    const [color, depth] = [gl.createRenderbuffer(), gl.createRenderbuffer()]
    const samples = Math.min(SAMPLES, gl.getParameter(gl.MAX_SAMPLES) as number)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.bindRenderbuffer(gl.RENDERBUFFER, color)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, width, height)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color)
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала сглаженный кадр')
    return { frame, color, depth }
  }

  // Глубина дюн с конца наезда: паровоз едет, когда камера уже стоит
  function createDunes(width: number, height: number): Target {
    const texture = createTexture(width, height, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала карту глубины')
    gl.viewport(0, 0, width, height)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.useProgram(parts.terrain.program)
    aim(parts.terrain, cameraAt(1), coverLens(framing.frame, width / height))
    // Иначе в шейдере осталась бы привязана сама карта, в которую идёт рисование
    aimShots(parts.terrain, [parts.sceneShot, parts.endShot], 1)
    show(2, parts.shadeMap.textures[0]!, parts.terrain.at.shade)
    gl.bindVertexArray(parts.near.array)
    gl.drawElements(gl.TRIANGLES, parts.near.count, gl.UNSIGNED_INT, 0)
    gl.disable(gl.DEPTH_TEST)
    return { frame, textures: [texture], width, height }
  }

  function createTargets(width: number, height: number, sandWidth: number) {
    const sandHeight = Math.max(1, Math.round((sandWidth * height) / width))
    const half = [Math.ceil(sandWidth / 2), Math.ceil(sandHeight / 2)] as const
    const quarter = [Math.ceil(sandWidth / 4), Math.ceil(sandHeight / 4)] as const
    const color = () => createTarget(width, height, [createTexture(width, height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)])
    const glow = ([w, h]: readonly [number, number]) => createTarget(w, h, [createTexture(w, h, gl.R16F, gl.RED, gl.HALF_FLOAT)])
    return {
      smoothed: createSmoothed(width, height),
      scene: color(),
      clock: color(),
      dunes: createDunes(sandWidth, sandHeight),
      sand: createTarget(sandWidth, sandHeight, [
        createTexture(sandWidth, sandHeight, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT),
        createTexture(sandWidth, sandHeight, gl.R16F, gl.RED, gl.HALF_FLOAT),
      ]),
      soft: [glow(half), glow(half)] as const,
      haze: [glow(quarter), glow(quarter)] as const,
    }
  }

  let targets: ReturnType<typeof createTargets> | undefined
  function release() {
    if (!targets) return
    const { smoothed, scene, clock, dunes, sand, soft, haze } = targets
    for (const { frame, textures } of [scene, clock, dunes, sand, ...soft, ...haze]) {
      gl.deleteFramebuffer(frame)
      textures.forEach((texture) => gl.deleteTexture(texture))
    }
    gl.deleteFramebuffer(smoothed.frame)
    gl.deleteRenderbuffer(smoothed.color)
    gl.deleteRenderbuffer(smoothed.depth)
    targets = undefined
  }

  function build() {
    const uploadPlate = (plate: TexImageSource) => {
      const texture = gl.createTexture()
      garbage.push(() => gl.deleteTexture(texture))
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, plate)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      smooth()
      return texture
    }
    return {
      clockShot: { texture: uploadPlate(plates.clock), view: diveCamera(1), lens: framing.plate },
      sceneShot: { texture: uploadPlate(plates.scene), view: cameraAt(0), lens: framing.plate },
      endShot: { texture: uploadPlate(plates.end), view: cameraAt(1), lens: framing.frame },
      sky: createProgram(shaders.SCREEN_VERTEX, shaders.SKY_FRAGMENT),
      terrain: createProgram(shaders.TERRAIN_VERTEX, shaders.TERRAIN_FRAGMENT),
      solid: createProgram(shaders.SOLID_VERTEX, shaders.SOLID_FRAGMENT),
      stream: createProgram(shaders.STREAM_VERTEX, shaders.STREAM_FRAGMENT),
      grain: createProgram(shaders.GRAIN_VERTEX, shaders.GRAIN_FRAGMENT),
      smoke: createProgram(shaders.SMOKE_VERTEX, shaders.GRAIN_FRAGMENT),
      shade: createProgram(shaders.SHADE_VERTEX, shaders.SHADE_FRAGMENT),
      shadeMap: createShadeMap(),
      blur: createProgram(shaders.SCREEN_VERTEX, shaders.BLUR_FRAGMENT),
      compose: createProgram(shaders.SCREEN_VERTEX, shaders.COMPOSE_FRAGMENT),
      near: uploadGrid(nearDunes(GROUND.columns, GROUND.rows)),
      far: uploadGrid(farDunes(220, 130)),
      body: uploadMesh(hourglassBody()),
      glass: uploadMesh(hourglassGlass()),
      empty: createArray(),
    }
  }

  let parts: ReturnType<typeof build>
  try {
    parts = build()
  } catch (error) {
    dispose()
    throw error
  }

  let shownSeconds = 0
  const routes: ({ array: WebGLVertexArrayObject; count: number } | undefined)[] = []
  function setRoute(index: number, data: ArrayBuffer) {
    // Опоздавший маршрут не нужен: подмена посреди полёта выглядела бы скачком
    if (isDisposed || (shownSeconds > 0 && momentAt(shownSeconds).route >= index)) return
    const array = createArray()
    upload(gl.ARRAY_BUFFER, data)
    const layout = [[4, gl.SHORT, 0], [4, gl.SHORT, 8], [4, gl.UNSIGNED_BYTE, 16], [4, gl.UNSIGNED_BYTE, 20], [4, gl.BYTE, 24]] as const
    layout.forEach(([size, type, offset], location) => {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, type, true, GRAIN_STRIDE, offset)
    })
    routes[index] = { array, count: data.byteLength / GRAIN_STRIDE }
  }

  function aim({ at }: Program, view: View, lens: Lens) {
    gl.uniform3f(at.eye!, ...view.eye)
    gl.uniform3f(at.right!, ...view.right)
    gl.uniform3f(at.up!, ...view.up)
    gl.uniform3f(at.back!, ...view.back)
    gl.uniform4f(at.lens!, lens.halfWidth, lens.halfHeight, lens.rise, lens.side)
  }

  function aimShots({ at }: Program, shots: readonly [Shot, Shot], dolly: number) {
    const all = (pick: (shot: Shot) => readonly number[]) => shots.flatMap((shot) => pick(shot))
    gl.uniform3fv(at['shotEye[0]'] ?? null, all(({ view }) => view.eye))
    gl.uniform3fv(at['shotRight[0]']!, all(({ view }) => view.right))
    gl.uniform3fv(at['shotUp[0]']!, all(({ view }) => view.up))
    gl.uniform3fv(at['shotBack[0]']!, all(({ view }) => view.back))
    gl.uniform4fv(at['shotLens[0]']!, all(({ lens }) => [lens.halfWidth, lens.halfHeight, lens.rise, lens.side]))
    gl.uniform1f(at.next!, reveal(dolly))
    gl.uniform1f(at.feather!, EDGE_FEATHER * (1 - dolly))
    show(0, shots[0].texture, at.plate)
    show(1, shots[1].texture, at.nextPlate)
  }

  function show(slot: number, texture: WebGLTexture, location: WebGLUniformLocation | null | undefined) {
    gl.activeTexture(gl.TEXTURE0 + slot)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.uniform1i(location ?? null, slot)
  }

  function fill() {
    gl.bindVertexArray(parts.empty)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  // clock — кадр часов, dolly — насколько камера доехала до построек
  function drawPlace(target: Target, view: View, lens: Lens, clock: number | null, dolly = 0, weather: Weather | null = null) {
    const { smoothed } = targets!
    const { width, height } = target
    const shots = [clock === null ? parts.sceneShot : parts.clockShot, parts.endShot] as const
    gl.bindFramebuffer(gl.FRAMEBUFFER, smoothed.frame)
    gl.viewport(0, 0, width, height)
    gl.depthMask(true)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(parts.sky.program)
    aim(parts.sky, view, lens)
    aimShots(parts.sky, shots, dolly)
    fill()

    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(parts.terrain.program)
    aim(parts.terrain, view, lens)
    aimShots(parts.terrain, shots, dolly)
    gl.uniform1f(parts.terrain.at.shaded!, weather ? 1 : 0)
    gl.uniform1f(parts.terrain.at.seconds!, weather?.seconds ?? 0)
    gl.uniform1f(parts.terrain.at.wind!, weather?.wind ?? 0)
    show(2, parts.shadeMap.textures[0]!, parts.terrain.at.shade)
    for (const dunes of [parts.far, parts.near]) {
      gl.bindVertexArray(dunes.array)
      gl.drawElements(gl.TRIANGLES, dunes.count, gl.UNSIGNED_INT, 0)
    }

    if (clock !== null) {
      gl.useProgram(parts.solid.program)
      aim(parts.solid, view, lens)
      gl.bindVertexArray(parts.body.array)
      gl.drawElements(gl.TRIANGLES, parts.body.count, gl.UNSIGNED_INT, 0)
      gl.useProgram(parts.stream.program)
      aim(parts.stream, view, lens)
      gl.uniform1f(parts.stream.at.clockFrame!, clock)
      gl.uniform1f(parts.stream.at.pixels!, width / (2 * lens.halfWidth))
      gl.bindVertexArray(parts.empty)
      gl.drawArrays(gl.POINTS, 0, STREAM_GRAINS)
      gl.useProgram(parts.solid.program)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      gl.enable(gl.CULL_FACE)
      gl.bindVertexArray(parts.glass.array)
      for (const side of [gl.FRONT, gl.BACK]) {
        gl.cullFace(side)
        gl.drawElements(gl.TRIANGLES, parts.glass.count, gl.UNSIGNED_INT, 0)
      }
      gl.disable(gl.CULL_FACE)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    }
    gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smoothed.frame)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target.frame)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
  }

  function blur(source: WebGLTexture, [first, second]: readonly [Target, Target], sigma: number) {
    const { program, at } = parts.blur
    gl.useProgram(program)
    gl.uniform1f(at.sigma!, sigma)
    for (const [target, image, x, y] of [[first, source, 1, 0], [second, first.textures[0]!, 0, 1]] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame)
      gl.viewport(0, 0, target.width, target.height)
      gl.uniform2f(at.stride!, x / targets!.sand.width, y / targets!.sand.height)
      show(0, image, at.image)
      fill()
    }
  }

  function grainsAt(seconds: number) {
    const { rise, route: wanted, frame, drive, isEmpty } = momentAt(seconds)
    // Следующая постройка ещё считается — стоит прежняя
    let route = wanted
    while (route > 0 && !routes[route]) route--
    const grains = routes[route]
    return isEmpty || !grains ? null : { ...grains, rise, frame, start: ROUTE_STARTS[route]!, drive: route === LOCOMOTIVE_ROUTE ? drive : 0 }
  }
  type Grains = NonNullable<ReturnType<typeof grainsAt>>

  function pour({ program, at }: Program, { array, rise, frame, start, drive }: Grains, count: number, radius: number, gain: number) {
    gl.useProgram(program)
    gl.uniform1f(at.frame!, frame)
    gl.uniform1f(at.start!, start)
    gl.uniform1f(at.rise!, rise ?? 0)
    gl.uniform1f(at.drive!, drive)
    gl.uniform1f(at.top!, framing.top)
    gl.uniform1f(at.radius!, radius)
    gl.uniform1f(at.gain!, gain)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.bindVertexArray(array)
    gl.drawArrays(gl.POINTS, 0, count)
    gl.disable(gl.BLEND)
  }

  function drawShade(grains: Grains, share: number) {
    const { frame, width, height } = parts.shadeMap
    const count = Math.max(1, Math.floor(Math.min(SHADE.grains, grains.count) * share))
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    pour(parts.shade, grains, count, SHADE.radius, (SHADE.density * SHADE.grains) / count)
  }

  function drawSmoke(seconds: number, view: View, lens: Lens, radius: number, scale: number) {
    const { program, at } = parts.smoke
    gl.useProgram(program)
    aim(parts.smoke, view, lens)
    gl.uniform1f(at.seconds!, seconds)
    gl.uniform1f(at.radius!, radius)
    gl.uniform1f(at.gain!, (SMOKE_GAIN * scale * scale) / (radius * radius))
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.bindVertexArray(parts.empty)
    gl.drawArrays(gl.POINTS, 0, SMOKE.puffs * shaders.PUFF_GRAINS)
    gl.disable(gl.BLEND)
  }

  function drawGrains(grains: Grains, seconds: number, view: View, lens: Lens, share: number) {
    const { sand, soft, haze } = targets!
    const count = Math.max(1, Math.floor(grains.count * share))
    const focal = sand.width / (2 * lens.halfWidth)
    const scale = focal / REFERENCE_FOCAL
    // Песчинок меньше — каждая крупнее, и поверхность остаётся сплошной
    const radius = Math.max(1, 0.95 * scale * Math.sqrt(REFERENCE_GRAINS / count))
    gl.bindFramebuffer(gl.FRAMEBUFFER, sand.frame)
    gl.viewport(0, 0, sand.width, sand.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(parts.grain.program)
    aim(parts.grain, view, lens)
    show(3, targets!.dunes.textures[0]!, parts.grain.at.dunes)
    pour(parts.grain, grains, count, radius, ((REFERENCE_GRAINS / count) * scale * scale) / (radius * radius))
    if (grains.drive > 0) drawSmoke(seconds, view, lens, radius, scale)
    blur(sand.textures[1]!, soft, SOFT * scale)
    blur(soft[1].textures[0]!, haze, HAZE * scale)
  }

  // sandWidth — ширина слоя песка в точках: он может быть грубее экрана
  function resize(width: number, height: number, sandWidth: number) {
    if (isDisposed) return
    release()
    canvas.width = width
    canvas.height = height
    targets = createTargets(width, height, sandWidth)
  }

  // share — какая доля песчинок рисуется
  function render(seconds: number, share = 1) {
    if (isDisposed || !targets) return
    shownSeconds = seconds
    const { clock, mix, dolly, wind } = momentAt(seconds)
    const lens = coverLens(framing.frame, canvas.width / canvas.height)
    if (clock !== null) drawPlace(targets.clock, diveCamera(clock), lens, clock)
    const grains = mix > 0 ? grainsAt(seconds) : null
    if (mix > 0) {
      const view = cameraAt(dolly)
      if (grains) drawShade(grains, share)
      drawPlace(targets.scene, view, lens, null, dolly, grains && { seconds, wind })
      if (grains) drawGrains(grains, seconds, view, lens, share)
    }
    const { program, at } = parts.compose
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(program)
    show(0, targets.scene.textures[0]!, at.scene)
    show(1, targets.clock.textures[0]!, at.clock)
    show(2, targets.sand.textures[0]!, at.tone)
    show(3, targets.sand.textures[1]!, at.loose)
    show(4, targets.soft[1].textures[0]!, at.soft)
    show(5, targets.haze[1].textures[0]!, at.haze)
    gl.uniform1f(at.blend!, clock === null ? 1 : mix)
    gl.uniform1f(at.grains!, grains ? 1 : 0)
    fill()
  }

  return { setRoute, resize, render, dispose }
}
