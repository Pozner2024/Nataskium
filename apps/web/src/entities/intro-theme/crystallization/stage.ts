// Сцена на WebGL2 без библиотек. Проходы: зеркало в растворе, лаборатория, дальние грани, кристаллы, раствор, стекло, глубина резкости
import type { Camera } from './camera'
import { createCrystals, CRYSTAL_STRIDE, FLOOR, sizeAt, type Vec } from './crystals'
import { BACK_FRAGMENT, CRYSTAL_FRAGMENT, CRYSTAL_VERTEX, FINAL_FRAGMENT, GLASS_FRAGMENT, GLASS_VERTEX, LIQUID_FRAGMENT, LIQUID_VERTEX, ROOM_FRAGMENT, SCREEN_VERTEX, withDetail, type Detail } from './shaders'
import { basis, boxOf, FAR, gameWindow, joined, NEAR, viewOf, type Box, type View } from './view'

export type Frame = {
  seconds: number
  camera: Camera
  level: number
  shift: number
  flash: number
  ripple: [number, number, number, number]
  drop: { height: number; visible: boolean }
  pipette: number
  beyond: number
}
// copies — скольким крупным кристаллам на кадр нужен свежий снимок того, что за ними; isLight — экономный формат цвета
export type Quality = Detail & { copies: number; isLight: boolean }
export type Stage = Awaited<ReturnType<typeof createStage>>

const DISH = { radius: 9.6, height: 2.75 }
export const DROP_AT = [0.6, -0.6] as const
// Мельче на экране — хватает общего снимка
const COPY_SIZE = 0.09
const PIPETTE_GONE = 14
const MIPS = 6
const COMPILE_POLL_MS = 16
const DISH_TINT = [1, 0.05, 0.05] as const

type Program = { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }
type Shape = { array: WebGLVertexArrayObject; count: number }
type Target = { frame: WebGLFramebuffer; texture: WebGLTexture; depth: WebGLTexture | null; width: number; height: number }

function lathe(profile: [number, number][], segments: number): Float32Array {
  const out: number[] = []
  for (let k = 0; k < profile.length - 1; k++) {
    const [[r0, z0], [r1, z1]] = [profile[k]!, profile[k + 1]!]
    const size = Math.hypot(r1 - r0, z1 - z0) || 1
    const [nr, nz] = [(z1 - z0) / size, (r0 - r1) / size]
    for (let i = 0; i < segments; i++) {
      const [a, b] = [(2 * Math.PI * i) / segments, (2 * Math.PI * (i + 1)) / segments]
      const corner = (angle: number, r: number, z: number) => [r * Math.cos(angle), r * Math.sin(angle), z, nr * Math.cos(angle), nr * Math.sin(angle), nz]
      out.push(...corner(a, r0, z0), ...corner(b, r0, z0), ...corner(b, r1, z1), ...corner(a, r0, z0), ...corner(b, r1, z1), ...corner(a, r1, z1))
    }
  }
  return new Float32Array(out)
}

function arc(centre: [number, number], radius: number, from: number, to: number, steps: number): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps
    return [centre[0] + Math.cos(a) * radius, centre[1] + Math.sin(a) * radius]
  })
}

function disc(radius: number, segments: number): Float32Array {
  return new Float32Array(Array.from({ length: segments }, (_, i) => {
    const [a, b] = [(2 * Math.PI * i) / segments, (2 * Math.PI * (i + 1)) / segments]
    return [0, 0, radius * Math.cos(a), radius * Math.sin(a), radius * Math.cos(b), radius * Math.sin(b)]
  }).flat())
}

export async function createStage(gl: WebGL2RenderingContext, plate: TexImageSource, around: TexImageSource, quality: Quality, signal: AbortSignal) {
  const crystals = createCrystals()

  // Сначала собираются все программы и только потом спрашивается результат: драйвер работает параллельно
  function build(vertex: string, fragment: string) {
    const program = gl.createProgram()!
    const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, withDetail(fragment, quality)]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      return shader
    })
    gl.linkProgram(program)
    return { program, shaders }
  }
  function linked({ program, shaders }: ReturnType<typeof build>): Program {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join('') || gl.getProgramInfoLog(program) || 'WebGL')
    }
    shaders.forEach((shader) => gl.deleteShader(shader))
    const names = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) => gl.getActiveUniform(program, i)!.name)
    return { program, at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) }
  }
  const drafts = {
    room: build(SCREEN_VERTEX, ROOM_FRAGMENT), back: build(CRYSTAL_VERTEX, BACK_FRAGMENT), crystal: build(CRYSTAL_VERTEX, CRYSTAL_FRAGMENT),
    glass: build(GLASS_VERTEX, GLASS_FRAGMENT), liquid: build(LIQUID_VERTEX, LIQUID_FRAGMENT), final: build(SCREEN_VERTEX, FINAL_FRAGMENT),
  }

  function mesh(data: Float32Array, sizes: number[]): Shape {
    const array = gl.createVertexArray()!
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    const stride = sizes.reduce((a, b) => a + b, 0)
    let offset = 0
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4)
      offset += size
    })
    return { array, count: data.length / stride }
  }
  // Все кристаллы в одном буфере: форма постоянна, меняется только размер
  const firsts: number[] = []
  const points: number[] = []
  for (const { vertices } of crystals) {
    firsts.push(points.length / CRYSTAL_STRIDE)
    points.push(...vertices)
  }
  const { radius: R, height: H } = DISH
  const shapes = {
    crystals: mesh(new Float32Array(points), [3, 3, 1]),
    dish: mesh(lathe([[R - 0.3, 0.02], ...arc([R - 0.3, 0.32], 0.3, -Math.PI / 2, 0, 5), ...arc([R - 0.13, H], 0.13, 0, Math.PI, 10)], 160), [3, 3]),
    pipette: mesh(lathe([[0.03, 0], [0.13, 0.02], [0.2, 1.4], ...arc([0.2, 2.9], 0.3, -Math.PI / 3, 0, 4), [0.5, 22]], 40), [3, 3]),
    drop: mesh(lathe([...arc([0, 0], 0.26, -Math.PI / 2, 0.5, 14), [0.14, 0.34], [0.05, 0.5], [0, 0.56]], 32), [3, 3]),
    liquid: mesh(disc(R - 0.27, 96), [2]),
    screen: { array: gl.createVertexArray()!, count: 3 },
  }

  function picture(source: TexImageSource) {
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  const [plateMap, aroundMap] = [picture(plate), picture(around)]

  // Яркость в кадре выше единицы, расстояние до граней — дробное: нужны дробные форматы
  const lightFormat = quality.isLight && gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA16F
  function target(width: number, height: number, format: number, { mips = 1, filter = gl.LINEAR as number, hasDepth = false } = {}): Target {
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, mips, format, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const frame = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    if (!hasDepth) return { frame, texture, depth: null, width, height }
    const depth = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, depth)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
    return { frame, texture, depth, width, height }
  }
  function createTargets(width: number, height: number) {
    return {
      main: target(width, height, lightFormat, { mips: Math.min(MIPS, Math.floor(Math.log2(Math.max(width, height))) + 1), hasDepth: true }),
      copy: target(width, height, lightFormat),
      backs: target(width, height, gl.RGBA16F, { filter: gl.NEAREST }),
      mirror: target(Math.ceil(width / 2), Math.ceil(height / 2), gl.RGBA16F, { hasDepth: true }),
    }
  }
  let targets: ReturnType<typeof createTargets> | undefined

  function resize(width: number, height: number) {
    for (const { frame, texture, depth } of Object.values(targets ?? {})) {
      gl.deleteFramebuffer(frame)
      gl.deleteTexture(texture)
      gl.deleteTexture(depth)
    }
    targets = createTargets(width, height)
  }

  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const isCompiling = () => !!parallel && Object.values(drafts).some(({ program }) => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === false)
  while (!signal.aborted && isCompiling()) await new Promise((resolve) => setTimeout(resolve, COMPILE_POLL_MS))
  signal.throwIfAborted()
  const programs = {
    room: linked(drafts.room), back: linked(drafts.back), crystal: linked(drafts.crystal),
    glass: linked(drafts.glass), liquid: linked(drafts.liquid), final: linked(drafts.final),
  }

  function render(frame: Frame) {
    if (!targets) return
    const { main, copy, backs, mirror } = targets
    const { width, height } = main
    const { camera } = frame
    const direct = viewOf(camera, width / height)
    const full: Box = [0, 0, width, height]

    function use({ program, at }: Program, view: View) {
      gl.useProgram(program)
      const units: [string, WebGLTexture | null][] = [['plate', plateMap], ['around', aroundMap], ['backs', backs.texture], ['behind', copy.texture], ['mirror', mirror.texture], ['image', main.texture], ['depth', main.depth]]
      units.forEach(([name, texture], unit) => {
        if (!at[name]) return
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(at[name]!, unit)
      })
      if (at.view) gl.uniformMatrix4fv(at.view, false, view.matrix)
      if (at.eye) gl.uniform3f(at.eye, ...view.eye)
      if (at.shift) gl.uniform1f(at.shift, frame.shift)
      if (at.level) gl.uniform1f(at.level, frame.level)
      if (at.canvas) gl.uniform2f(at.canvas, width, height)
      return at
    }

    function finish() {
      if (frame.beyond < 1) {
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, main.texture)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      const at = use(programs.final, direct)
      gl.uniform4f(at.lens!, camera.focus, camera.blur, NEAR, FAR)
      gl.uniform4f(at.game!, ...gameWindow(width / height))
      gl.uniform1f(at.beyond!, frame.beyond)
      gl.uniform1f(at.flash!, frame.flash)
      gl.bindVertexArray(shapes.screen.array)
      gl.drawArrays(gl.TRIANGLES, 0, shapes.screen.count)
    }
    gl.disable(gl.BLEND)
    // Сцену уже закрыл фон задания
    if (frame.beyond >= 1) return finish()

    const living = crystals.map((crystal, i) => {
      const size = sizeAt(crystal, frame.seconds)
      const centre: Vec = [crystal.at[0], crystal.at[1], FLOOR + size * 0.75]
      return { crystal, i, size, centre, far: Math.hypot(...centre.map((value, k) => value - camera.eye[k]!)) }
    }).filter(({ size }) => size > 0.004).sort((a, b) => b.far - a.far)
    type Living = (typeof living)[number]
    const seenIn = (view: View, w: number, h: number) => living.map((one) => ({ one, box: boxOf(view, one.centre, one.size * 1.15, w, h) })).filter((seen): seen is { one: Living; box: Box } => !!seen.box)
    const drawCrystal = (at: Program['at'], { crystal, i, size, centre }: Living) => {
      gl.uniform4f(at.body!, crystal.at[0], crystal.at[1], FLOOR + 0.01, size)
      if (at.size) gl.uniform1f(at.size, size)
      if (at.centre) gl.uniform3f(at.centre, ...centre)
      gl.drawArrays(gl.TRIANGLES, firsts[i]!, crystal.vertices.length / CRYSTAL_STRIDE)
    }

    // Стекло и кристаллы преломляют то, что нарисовано до них. Копируется только изменившаяся часть кадра
    let changed: Box | null = full
    function snapshot() {
      if (!changed) return
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.frame)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy.frame)
      gl.blitFramebuffer(...changed, ...changed, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, main.frame)
      changed = null
    }
    function glass(shape: Shape, body: readonly [number, number, number, number], tint: readonly [number, number, number], side: number) {
      const at = use(programs.glass, direct)
      gl.uniform4f(at.body!, ...body)
      gl.uniform3f(at.tint!, ...tint)
      gl.cullFace(side)
      gl.bindVertexArray(shape.array)
      gl.drawArrays(gl.TRIANGLES, 0, shape.count)
      gl.cullFace(gl.BACK)
    }

    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.enable(gl.CULL_FACE)
    gl.clearColor(0, 0, 0, 0)

    const flipped = viewOf(camera, width / height, frame.level)
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame)
    gl.viewport(0, 0, mirror.width, mirror.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    // Под раствором отражаться нечему
    const reflected = seenIn(flipped, mirror.width, mirror.height).filter(({ one }) => FLOOR + one.size * 2.2 > frame.level)
    if (reflected.length) {
      const at = use(programs.crystal, flipped)
      gl.uniform1f(at.mirrored!, 1)
      gl.bindVertexArray(shapes.crystals.array)
      gl.cullFace(gl.FRONT)
      reflected.forEach(({ one }) => drawCrystal(at, one))
      gl.cullFace(gl.BACK)
    }
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT])

    const seen = seenIn(direct, width, height)
    gl.viewport(0, 0, width, height)
    if (seen.length) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, backs.frame)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const at = use(programs.back, direct)
      gl.bindVertexArray(shapes.crystals.array)
      gl.cullFace(gl.FRONT)
      // Глубины нет: остаются дальние грани самого близкого кристалла
      seen.forEach(({ one }) => drawCrystal(at, one))
      gl.cullFace(gl.BACK)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, main.frame)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    const room = use(programs.room, direct)
    const { f, r, u } = basis(camera)
    const wide = camera.tan * (width / height)
    gl.uniform3f(room.right!, r[0] * wide, r[1] * wide, r[2] * wide)
    gl.uniform3f(room.up!, u[0] * camera.tan, u[1] * camera.tan, u[2] * camera.tan)
    gl.uniform3f(room.ahead!, ...f)
    gl.uniform1f(room.lod!, 1)
    gl.bindVertexArray(shapes.screen.array)
    gl.drawArrays(gl.TRIANGLES, 0, shapes.screen.count)
    gl.enable(gl.DEPTH_TEST)
    snapshot()

    // Дальняя стенка чашки, затем содержимое, ближняя стенка — последней
    const dish = boxOf(direct, [0, 0, DISH.height / 2], R + 0.5, width, height)
    glass(shapes.dish, [0, 0, 0, 1], DISH_TINT, gl.FRONT)
    changed = dish

    if (seen.length) {
      const share = ({ size, far }: Living) => size / far / camera.tan
      const large = new Set(seen.map(({ one }) => one).filter((one) => share(one) > COPY_SIZE).sort((a, b) => share(b) - share(a)).slice(0, quality.copies))
      const at = use(programs.crystal, direct)
      gl.uniform1f(at.mirrored!, 0)
      gl.bindVertexArray(shapes.crystals.array)
      for (const { one, box } of seen) {
        if (large.has(one)) snapshot()
        drawCrystal(at, one)
        changed = joined(changed, box)
      }
    }
    snapshot()

    const liquid = use(programs.liquid, direct)
    gl.uniform4f(liquid.ripple!, ...frame.ripple)
    gl.bindVertexArray(shapes.liquid.array)
    gl.disable(gl.CULL_FACE)
    gl.drawArrays(gl.TRIANGLES, 0, shapes.liquid.count)
    gl.enable(gl.CULL_FACE)
    changed = dish

    // Внутри чашки ближней стенки перед камерой уже нет
    if (Math.hypot(camera.eye[0], camera.eye[1]) > R) snapshot()
    if (frame.drop.visible) glass(shapes.drop, [DROP_AT[0], DROP_AT[1], frame.drop.height, 1], [0, 0.25, 0.9], gl.BACK)
    if (frame.pipette < PIPETTE_GONE) glass(shapes.pipette, [DROP_AT[0], DROP_AT[1], frame.pipette, 1], [0.2, 0.12, 0.6], gl.BACK)
    glass(shapes.dish, [0, 0, 0, 1], DISH_TINT, gl.BACK)
    finish()
  }

  return { render, resize, hero: crystals[0]! }
}
