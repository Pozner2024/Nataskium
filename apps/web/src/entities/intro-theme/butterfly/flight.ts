// Класс, книга и бабочка на видеокарте
import type { Art } from './art'
import { createGpu, type Program } from '../stage/gpu'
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
  // Прогрев: рисуется весь класс, а не только видимое
  isWarmUp?: boolean
}
export type Flight = {
  render: (shot: Shot) => void
  // Полёт окончен: остаётся только то, что видно на развороте
  land: () => void
  dispose: () => void
}

// Вершины без повторов; indices перечисляют их по три на треугольник
type Surface = { vertices: Float32Array; indices: Uint32Array }
type Part = Group & { away: number }
type Mesh = { array: WebGLVertexArrayObject; count: number }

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
// Запас у края листа, метры
const SHEET_EDGE = 0.002
const VIEW_MARGIN = -0.015
const POSE_VECTORS = ['eye', 'right', 'up', 'forward', 'bug', 'aim', 'across', 'normal'] as const
const CONTACT_SIZE = 256
const CONTACT_LEVELS = 9
const WING_ROWS = 32
const WING_COLUMNS = 24
const BODY_COLUMNS = 7

const UNIT = { wing: 0, city: 1, shade: 2, materials: 3, pages: 4, occlusion: 5, wingCast: 6, camera: 7, bookplate: 8, bookMask: 9 } as const

// Шов проходит в прозрачном просвете между усиком и крылом, рисунок обтягивает и крылья, и тело
function buildInsect(): Surface {
  const vertices: number[] = []
  const indices: number[] = []
  for (const sign of [-1, 1]) {
    for (const wing of [0, 1]) {
      const columns = wing ? WING_COLUMNS : BODY_COLUMNS
      const first = vertices.length / FLOATS_PER_VERTEX
      const at = (i: number, j: number) => first + i * (WING_ROWS + 1) + j
      for (let i = 0; i <= columns; i++) {
        for (let j = 0; j <= WING_ROWS; j++) {
          const v = j / WING_ROWS
          const hinge = 0.065 - 0.018 * motion.ramp(v, 0.42, 0.67)
          const seam = hinge + Math.max(0, 0.325 - v) * 1.02
          const u = wing ? mix(seam, 1, i / columns) : (seam * i) / columns
          vertices.push(sign, u, v, wing, hinge, 0, 0.5 + sign * 0.5 * u, v, 5)
        }
      }
      for (let i = 0; i < columns; i++) {
        for (let j = 0; j < WING_ROWS; j++) {
          indices.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1))
        }
      }
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}

// Границы кадра: плоскость перед камерой и четыре по краям экрана
function aimPlanes(planes: Vector[], { forward, right, up, lens }: Pose, aspect: number) {
  for (let i = 0; i < 3; i++) {
    planes[0]![i] = forward[i]!
    for (const sign of [-1, 1]) {
      planes[sign < 0 ? 1 : 3]![i] = forward[i]! + sign * right[i]! * lens / aspect
      planes[sign < 0 ? 2 : 4]![i] = forward[i]! + sign * up[i]! * lens
    }
  }
}

function isInView({ lo, hi }: Group, eye: Vector, planes: Vector[]): boolean {
  for (const plane of planes) {
    let distance = 0
    for (let i = 0; i < 3; i++) distance += ((plane[i]! > 0 ? hi : lo)[i]! - eye[i]!) * plane[i]!
    if (distance < VIEW_MARGIN) return false
  }
  return true
}

// Лист закрывает весь кадр: лучи через углы экрана падают внутрь него
function fillsView({ lo, hi }: Group, { eye, forward, right, up, lens }: Pose, aspect: number): boolean {
  return [[-1, -1], [-1, 1], [1, -1], [1, 1]].every(([x, y]) => {
    const ray = forward.map((v, i) => v + (x! * right[i]! * aspect + y! * up[i]!) / lens) as Vector
    if (ray[1] >= 0) return false
    const length = (hi[1]! - eye[1]) / ray[1]
    return length > 0 && [0, 2].every((i) => {
      const point = eye[i]! + length * ray[i]!
      return point > lo[i]! + SHEET_EDGE && point < hi[i]! - SHEET_EDGE
    })
  })
}

// Лист под бабочкой — раньше всех
function distanceTo({ lo, hi, kind }: Group, eye: Vector): number {
  if (kind === 'paper') return -1
  let distance = 0
  for (let i = 0; i < 3; i++) distance += (0.5 * (lo[i]! + hi[i]!) - eye[i]!) ** 2
  return distance
}

function frameFromAbove(pose: Pose, height: number, { scale, offsetX, offsetY }: Framing) {
  const metersPerPixel = motion.halfSpan / (300 * scale)
  pose.eye = [
    motion.startX - offsetX * metersPerPixel,
    motion.pageY + height * pose.lens * 0.5 * metersPerPixel,
    offsetY * metersPerPixel,
  ]
}

export function createFlight(gl: WebGL2RenderingContext, { vertices, indices, groups }: Room, art: Art, isLight: boolean, canBlur = true): Flight {
  const gpu = createGpu(gl)
  try {
    return { ...buildFlight({ vertices, indices }, groups, art), dispose: gpu.dispose }
  } catch (error) {
    gpu.dispose()
    throw error
  }

  // Вершины и картинки после загрузки на видеокарту в памяти страницы не держим: внутренние функции их не используют
  function buildFlight(surface: Surface, groups: Group[], art: Art): Pick<Flight, 'render' | 'land'> {
    const { size: shadowSize, texel, base } = isLight ? SHADOW.light : SHADOW.full
    const define = `#define SHADE_TEXEL ${texel}\n#define SHADE_BASE ${base}`
    // Детали с прозрачностью и всё остальное: один код, разные сборки
    const cutout = gpu.program(FLIGHT_VERTEX, FLIGHT_FRAGMENT, `#define CUTOUT\n${define}`)
    const solid = gpu.program(FLIGHT_VERTEX, FLIGHT_FRAGMENT, define)
    for (const { program, at } of [cutout, solid]) {
      gl.useProgram(program)
      gl.uniform1f(at('spanScale'), 1)
      gl.uniform3f(at('spread'), motion.spread.x, motion.spread.leaf, motion.spread.top)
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

    const roomMesh = uploadMesh(surface)
    const insect = uploadMesh(buildInsect())
    gl.enable(gl.DEPTH_TEST)
    bakeSunShadow(solid, roomMesh, shadowSize)
    const contact = createContactShadow(cutout, insect)
    // Слабой видеокарте проводник не включает размытие: не создаём и не компилируем его вообще.
    const lens = canBlur ? createLens(gl, gpu, UNIT.camera) : null
    const parts = groups.map((group): Part => ({ ...group, away: 0 }))
    const planes = Array.from({ length: 5 }, (): Vector => [0, 0, 0])
    // Списки живут между кадрами: новые в каждом кадре — работа для сборщика мусора
    const solids: Part[] = []
    const flowers: Part[] = []
    const glass: Part[] = []
    const drawParts = createBatch(parts.length)

    // Ближние части первыми: закрытые точки не считаются
    function collect(pose: Pose, aspect: number, isWhole: boolean) {
      solids.length = flowers.length = glass.length = 0
      aimPlanes(planes, pose, aspect)
      let sheet: Part | undefined
      for (const part of parts) {
        if (!isWhole && !isInView(part, pose.eye, planes)) continue
        if (!isWhole && !sheet && part.kind === 'paper' && fillsView(part, pose, aspect)) sheet = part
        part.away = distanceTo(part, pose.eye)
        const list = part.kind === 'glass' ? glass : part.kind === 'flowers' ? flowers : solids
        list.push(part)
      }
      if (sheet) {
        solids.length = flowers.length = glass.length = 0
        solids.push(sheet)
      }
      solids.sort((a, b) => a.away - b.away)
    }

    function land() {
      lens?.release()
      gl.deleteTexture(garden)
      // Без текстуры браузер предупреждает о каждом кадре
      gl.activeTexture(gl.TEXTURE0 + UNIT.city)
      gl.bindTexture(gl.TEXTURE_2D, gpu.texture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }

    function render({ time, playbackTime, width, height, reveal, framing, mask = 0, hasBlur = true, isWarmUp = false }: Shot) {
      const pose = activityCamera(time, width, height, playbackTime)
      if (framing) frameFromAbove(pose, height, framing)
      const { eye, forward, bug, print } = pose
      const columns = gl.drawingBufferWidth
      const rows = gl.drawingBufferHeight
      const isBlurred = hasBlur && time < BLUR_END
      if (isBlurred) lens?.prepare(columns, rows)
      if (!isBlurred) lens?.release()
      const focus = dot(forward, bug) - dot(forward, eye)
      const aperture = lens && isBlurred ? motion.ramp(time, 4.52, 6.12) * (1 - motion.ramp(time, motion.sourceDuration - 3.1, BLUR_END)) : 0
      const look = { time, width, height, reveal, focus, mask }
      const isShadowed = bug[1] < 1.105 && time > motion.flight - 0.47 && print < 1
      aim(cutout, pose, look)
      if (isShadowed) contact.cast()
      gl.viewport(0, 0, columns, rows)
      if (aperture > 0) lens?.begin()
      gl.clearColor(0.92, 0.93, 0.94, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      collect(pose, width / height, isWarmUp)
      gl.bindVertexArray(roomMesh.array)
      aim(solid, pose, look)
      solid.setInteger('shadowed', isShadowed ? 1 : 0)
      drawParts(solids)
      gl.useProgram(cutout.program)
      drawParts(flowers)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      drawParts(glass)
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

  function uploadMesh({ vertices, indices }: Surface): Mesh {
    const array = gpu.vertexArray()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer())
    gl.bufferData(gl.ARRAY_BUFFER, vertices as Float32Array<ArrayBuffer>, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.buffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices as Uint32Array<ArrayBuffer>, gl.STATIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, VERTEX_BYTES, i * 3 * FLOAT_BYTES)
    }
    return { array, count: indices.length }
  }

  function drawMesh({ array, count }: Mesh) {
    gl.bindVertexArray(array)
    drawGroup({ start: 0, end: count })
  }

  function drawGroup({ start, end }: Pick<Group, 'start' | 'end'>) {
    gl.drawElements(gl.TRIANGLES, end - start, gl.UNSIGNED_INT, start * Uint32Array.BYTES_PER_ELEMENT)
  }

  // Все части одним вызовом в том же порядке; без расширения — по одной
  function createBatch(size: number) {
    const batch = gl.getExtension('WEBGL_multi_draw')
    const counts = new Int32Array(size)
    const offsets = new Int32Array(size)
    return (parts: Part[]) => {
      if (!parts.length) return
      if (!batch) return parts.forEach(drawGroup)
      parts.forEach(({ start, end }, i) => {
        counts[i] = end - start
        offsets[i] = start * Uint32Array.BYTES_PER_ELEMENT
      })
      batch.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, offsets, 0, parts.length)
    }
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
      // MAX множители не читает, но с другими видеокарта iPhone может собрать шейдер заново посреди показа
      gl.blendFunc(gl.ONE, gl.ONE)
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

  function aim({ program, at, setFloat, setInteger }: Program, pose: Pose, { time, width, height, reveal, focus, mask }: Look) {
    gl.useProgram(program)
    for (const name of POSE_VECTORS) gl.uniform3fv(at(name), pose[name])
    gl.uniform1f(at('focus'), focus)
    gl.uniform1f(at('age'), time - motion.flight)
    gl.uniform4f(at('flutter'), pose.beat, pose.amplitude, pose.air, pose.bank)
    gl.uniform2f(at('lens'), (pose.lens * height) / width, pose.lens)
    setFloat('tall', width < height ? 1 : 0)
    setFloat('reveal', reveal)
    setFloat('imprint', pose.print)
    setInteger('bookAnimationMask', mask)
  }
}
