// Класс, книга и бабочка на видеокарте
import type { Art } from './art'
import { createGpu, type Program } from './gpu'
import { createLens } from './lens'
import { dot, mix, type Vector } from './math'
import { activityCamera, motion, type Pose } from './motion'
import type { Group, Room } from './room'
import { FLIGHT_FRAGMENT, FLIGHT_VERTEX } from './shaders'

// Первый кадр снят сверху и подогнан под рисунок карандашом: масштаб и сдвиг в точках холста
export type Framing = { scale: number; offsetX: number; offsetY: number }
export type Shot = {
  time: number
  playbackTime: number
  // Кадр в точках холста карандаша; сам холст сцены может быть грубее
  width: number
  height: number
  // Докуда от груди дошла краска, в точках рисунка
  reveal: number
  framing?: Framing | null
  // Биты бабочек, которых нет на странице
  mask?: number
  // Размытие по глубине
  hasBlur?: boolean
}
export type Flight = {
  render: (shot: Shot) => void
  // Полёт окончен: остаётся только то, что видно на развороте
  land: () => void
  dispose: () => void
}

type Mesh = { array: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number }

export const FULL_REVEAL = 382
// Одиннадцать бабочек напечатаны на странице, двенадцатая прилетела
const VISITOR_BIT = 1 << 11
const FLOATS_PER_VERTEX = 9
const FLOAT_BYTES = 4
const VERTEX_BYTES = FLOATS_PER_VERTEX * FLOAT_BYTES
// Чем грубее карта теней, тем больше шаг выборки и отступ (0.5 − base): иначе на парте и полу видна рябь
const SHADOW = { full: { size: 2048, texel: '.00048', base: '.4979' }, light: { size: 1024, texel: '.00096', base: '.4958' } }
// Размытие уходит до посадки
const BLUR_END = motion.sourceDuration - 1.6
// Для окон с такими пропорциями на странице останется всё, что видно
const NARROWEST = 0.2
const WIDEST = 5
const ASPECT_STEP = 1.03
const CONTACT_SIZE = 256
const CONTACT_LEVELS = 9
const WING_ROWS = 32
const WING_COLUMNS = 24
const BODY_COLUMNS = 7

const UNIT = { wing: 0, city: 1, shade: 2, materials: 3, pages: 4, occlusion: 5, wingCast: 6, camera: 7, bookplate: 8, bookMask: 9 } as const

// Шов проходит в прозрачном просвете между усиком и крылом, рисунок обтягивает и крылья, и тело
function buildInsect(): Float32Array {
  const vertices: number[] = []
  for (const sign of [-1, 1]) {
    for (const wing of [0, 1]) {
      const columns = wing ? WING_COLUMNS : BODY_COLUMNS
      const vertex = (i: number, j: number) => {
        const v = j / WING_ROWS
        const hinge = 0.065 - 0.018 * motion.ramp(v, 0.42, 0.67)
        const seam = hinge + Math.max(0, 0.325 - v) * 1.02
        const u = wing ? mix(seam, 1, i / columns) : (seam * i) / columns
        vertices.push(sign, u, v, wing, hinge, 0, 0.5 + sign * 0.5 * u, v, 5)
      }
      for (let i = 0; i < columns; i++) {
        for (let j = 0; j < WING_ROWS; j++) {
          vertex(i, j)
          vertex(i + 1, j)
          vertex(i + 1, j + 1)
          vertex(i, j)
          vertex(i + 1, j + 1)
          vertex(i, j + 1)
        }
      }
    }
  }
  return new Float32Array(vertices)
}

// Части класса, которые попадают в кадр
function visibleGroups(groups: Group[], { eye, forward, right, up, lens }: Pose, aspect: number): Group[] {
  const planes: Vector[] = [forward]
  for (const sign of [-1, 1]) {
    planes.push(forward.map((v, i) => v + sign * right[i]! * lens / aspect) as Vector)
    planes.push(forward.map((v, i) => v + sign * up[i]! * lens) as Vector)
  }
  return groups.filter(({ lo, hi }) => planes.every((plane) => {
    const distance = plane.reduce((sum, n, i) => sum + ((n > 0 ? hi : lo)[i]! - eye[i]!) * n, 0)
    return distance >= -0.015
  }))
}

// Части класса, видимые в последнем кадре при любом размере окна
function pageGroups(groups: Group[]): Group[] {
  const visible = new Set<Group>()
  for (let aspect = NARROWEST; aspect <= WIDEST; aspect *= ASPECT_STEP) {
    const pose = activityCamera(motion.sourceDuration, aspect, 1, motion.duration)
    visibleGroups(groups, pose, aspect).forEach((group) => visible.add(group))
  }
  return groups.filter((group) => visible.has(group))
}

// Ближние части первыми: закрытые точки не считаются. Лист под бабочкой — раньше всех
function nearestFirst(groups: Group[], eye: Vector): Group[] {
  const distance = ({ lo, hi, kind }: Group) => kind === 'paper' ? -1 : eye.reduce((sum, e, i) => sum + (0.5 * (lo[i]! + hi[i]!) - e) ** 2, 0)
  return groups
    .map((group) => ({ group, away: distance(group) }))
    .sort((a, b) => a.away - b.away)
    .map(({ group }) => group)
}

function frameFromAbove(pose: Pose, height: number, { scale, offsetX, offsetY }: Framing) {
  const metersPerPixel = motion.halfSpan / (300 * scale)
  pose.eye = [
    motion.startX - offsetX * metersPerPixel,
    motion.pageY + height * pose.lens * 0.5 * metersPerPixel,
    offsetY * metersPerPixel,
  ]
}

export function createFlight(gl: WebGL2RenderingContext, { vertices, groups }: Room, art: Art, isLight: boolean): Flight {
  const gpu = createGpu(gl)
  try {
    return { ...buildFlight(vertices, groups, art), dispose: gpu.dispose }
  } catch (error) {
    gpu.dispose()
    throw error
  }

  // Вершины и картинки после загрузки на видеокарту в памяти страницы не держим: внутренние функции их не используют
  function buildFlight(vertices: Float32Array, allGroups: Group[], art: Art): Pick<Flight, 'render' | 'land'> {
    const { size: shadowSize, texel, base } = isLight ? SHADOW.light : SHADOW.full
    const define = `#define SHADE_TEXEL ${texel}\n#define SHADE_BASE ${base}`
    // Детали с прозрачностью и всё остальное: один код, разные сборки
    const cutout = gpu.program(FLIGHT_VERTEX, FLIGHT_FRAGMENT, `#define CUTOUT\n${define}`)
    const solid = gpu.program(FLIGHT_VERTEX, FLIGHT_FRAGMENT, define)
    for (const { program, at } of [cutout, solid]) {
      gl.useProgram(program)
      for (const [name, unit] of Object.entries(UNIT)) gl.uniform1i(at(name), unit)
    }
    const garden = uploadPicture(UNIT.city, art.garden)
    const images: [number, HTMLImageElement][] = [
      [UNIT.wing, art.wings],
      [UNIT.materials, art.materials],
      [UNIT.pages, art.books],
      [UNIT.occlusion, art.ambient],
      [UNIT.bookplate, art.textbook],
    ]
    for (const [unit, image] of images) uploadPicture(unit, image)
    // В маске номера бабочек: соседние точки смешивать нельзя
    uploadImage(UNIT.bookMask, art.mask)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)

    let groups = allGroups
    let roomMesh = uploadMesh(vertices)
    const insect = uploadMesh(buildInsect())
    gl.enable(gl.DEPTH_TEST)
    bakeSunShadow(solid, roomMesh, shadowSize)
    const contact = createContactShadow(cutout, insect)
    const lens = createLens(gl, gpu, UNIT.camera)

    function land() {
      lens?.release()
      gl.deleteTexture(garden)
      // Без текстуры браузер предупреждает о каждом кадре
      gl.activeTexture(gl.TEXTURE0 + UNIT.city)
      gl.bindTexture(gl.TEXTURE_2D, gpu.texture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      const trimmed = keepGroups(roomMesh, pageGroups(groups))
      gl.deleteVertexArray(roomMesh.array)
      gl.deleteBuffer(roomMesh.buffer)
      roomMesh = trimmed.mesh
      groups = trimmed.groups
    }

    function render({ time, playbackTime, width, height, reveal, framing, mask = 0, hasBlur = true }: Shot) {
      const pose = activityCamera(time, width, height, playbackTime)
      if (framing) frameFromAbove(pose, height, framing)
      const { eye, forward, bug, print } = pose
      const [columns, rows] = [gl.drawingBufferWidth, gl.drawingBufferHeight]
      const isBlurred = hasBlur && time < BLUR_END
      if (isBlurred) lens?.prepare(columns, rows)
      if (!hasBlur) lens?.release()
      const focus = dot(forward, bug) - dot(forward, eye)
      const aperture = lens && isBlurred ? motion.ramp(time, 4.52, 6.12) * (1 - motion.ramp(time, motion.sourceDuration - 3.1, BLUR_END)) : 0
      const use = (pass: Program) => aim(pass, pose, { time, width, height, reveal, focus, mask })
      const isShadowed = bug[1] < 1.105 && time > motion.flight - 0.47 && print < 1
      if (isShadowed) {
        use(cutout)
        contact.cast()
      }
      gl.viewport(0, 0, columns, rows)
      if (aperture > 0) lens?.begin()
      gl.clearColor(0.92, 0.93, 0.94, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const visible = visibleGroups(groups, pose, width / height)
      gl.bindVertexArray(roomMesh.array)
      use(solid)
      gl.uniform1i(solid.at('shadowed'), isShadowed ? 1 : 0)
      nearestFirst(visible.filter(({ kind }) => kind !== 'glass' && kind !== 'flowers'), eye).forEach(drawGroup)
      use(cutout)
      visible.filter(({ kind }) => kind === 'flowers').forEach(drawGroup)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      visible.filter(({ kind }) => kind === 'glass').forEach(drawGroup)
      if (reveal > 0 && !(mask & VISITOR_BIT)) {
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
        drawMesh(insect)
      }
      gl.disable(gl.BLEND)
      if (aperture > 0) lens?.finish(aperture)
    }

    return { render, land }
  }

  function uploadPicture(unit: number, image: HTMLImageElement): WebGLTexture {
    const texture = uploadImage(unit, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
    return texture
  }

  function uploadImage(unit: number, image: HTMLImageElement): WebGLTexture {
    const texture = gpu.texture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    clampEdges()
    return texture
  }

  function clampEdges() {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  function uploadMesh(data: Float32Array): Mesh {
    const mesh = createMesh(data.length / FLOATS_PER_VERTEX)
    gl.bufferData(gl.ARRAY_BUFFER, data as Float32Array<ArrayBuffer>, gl.STATIC_DRAW)
    return mesh
  }

  // Копия нужных частей прямо на видеокарте
  function keepGroups(source: Mesh, kept: Group[]) {
    const mesh = createMesh(kept.reduce((sum, { start, end }) => sum + end - start, 0))
    gl.bufferData(gl.ARRAY_BUFFER, mesh.count * VERTEX_BYTES, gl.STATIC_DRAW)
    gl.bindBuffer(gl.COPY_READ_BUFFER, source.buffer)
    let next = 0
    const groups = kept.map((group) => {
      const start = next
      next += group.end - group.start
      gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.ARRAY_BUFFER, group.start * VERTEX_BYTES, start * VERTEX_BYTES, (next - start) * VERTEX_BYTES)
      return { ...group, start, end: next }
    })
    gl.bindBuffer(gl.COPY_READ_BUFFER, null)
    return { mesh, groups }
  }

  function createMesh(count: number): Mesh {
    const array = gpu.vertexArray()
    const buffer = gpu.buffer()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, VERTEX_BYTES, i * 3 * FLOAT_BYTES)
    }
    return { array, buffer, count }
  }

  function drawMesh({ array, count }: Mesh) {
    gl.bindVertexArray(array)
    gl.drawArrays(gl.TRIANGLES, 0, count)
  }

  function drawGroup({ start, end }: Group) {
    gl.drawArrays(gl.TRIANGLES, start, end - start)
  }

  function requireFrame() {
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала карту теней')
  }

  // Солнце и класс неподвижны: тень считается один раз
  function bakeSunShadow({ program, at }: Program, mesh: Mesh, size: number) {
    const depth = gpu.texture()
    gl.activeTexture(gl.TEXTURE0 + UNIT.shade)
    gl.bindTexture(gl.TEXTURE_2D, depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.framebuffer())
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    requireFrame()
    // Нельзя читать текстуру, в которую идёт запись
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.viewport(0, 0, size, size)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.useProgram(program)
    gl.uniform1i(at('baking'), 1)
    drawMesh(mesh)
    gl.uniform1i(at('baking'), 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, depth)
  }

  // Силуэт крыльев сверху: по нему ложится тень на страницу и парту
  function createContactShadow({ at }: Program, mesh: Mesh) {
    const silhouette = gpu.texture()
    const frame = gpu.framebuffer()
    gl.activeTexture(gl.TEXTURE0 + UNIT.wingCast)
    gl.bindTexture(gl.TEXTURE_2D, silhouette)
    gl.texStorage2D(gl.TEXTURE_2D, CONTACT_LEVELS, gl.R8, CONTACT_SIZE, CONTACT_SIZE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    clampEdges()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, silhouette, 0)
    requireFrame()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    // Программа с прозрачностью уже выбрана и настроена на кадр
    function cast() {
      gl.activeTexture(gl.TEXTURE0 + UNIT.wingCast)
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.viewport(0, 0, CONTACT_SIZE, CONTACT_SIZE)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendEquation(gl.MAX)
      gl.uniform1i(at('casting'), 1)
      drawMesh(mesh)
      gl.uniform1i(at('casting'), 0)
      gl.blendEquation(gl.FUNC_ADD)
      gl.disable(gl.BLEND)
      gl.enable(gl.DEPTH_TEST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindTexture(gl.TEXTURE_2D, silhouette)
      gl.generateMipmap(gl.TEXTURE_2D)
    }

    return { cast }
  }

  type Look = { time: number; width: number; height: number; reveal: number; focus: number; mask: number }

  function aim({ program, at }: Program, pose: Pose, { time, width, height, reveal, focus, mask }: Look) {
    const { eye, right, up, forward, bug, aim: heading, across, normal, lens, beat, amplitude, air, bank } = pose
    gl.useProgram(program)
    const vectors = { eye, right, up, forward, bug, aim: heading, across, normal }
    for (const [name, value] of Object.entries(vectors)) gl.uniform3fv(at(name), value)
    gl.uniform1f(at('focus'), focus)
    gl.uniform1f(at('tall'), width < height ? 1 : 0)
    gl.uniform1f(at('age'), time - motion.flight)
    gl.uniform1f(at('reveal'), reveal)
    gl.uniform1f(at('spanScale'), 1)
    gl.uniform1f(at('imprint'), pose.print)
    gl.uniform1i(at('bookAnimationMask'), mask)
    gl.uniform3f(at('spread'), motion.spread.x, motion.spread.leaf, motion.spread.top)
    gl.uniform4f(at('flutter'), beat, amplitude, air, bank)
    gl.uniform2f(at('lens'), (lens * height) / width, lens)
  }
}
