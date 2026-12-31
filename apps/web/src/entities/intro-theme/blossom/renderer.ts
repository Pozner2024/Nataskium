// Терраса на видеокарте: карта теней, отражение в столешнице, сцена с ветками и размытие
import { createGpu, type Program } from '../stage/gpu'
import type { Vector } from '../stage/mesh'
import type { Art } from './art'
import { createAtlas } from './artwork'
import { createCamera } from './camera'
import { STRIDE, type Cluster, type GroupName, type Mesh } from './geometry'
import { motion, type ItemName, type Pose } from './motion'
import { COAST_FRAGMENT, SCREEN_VERTEX, SHADOW_FRAGMENT, TERRACE_FRAGMENT, TERRACE_VERTEX } from './shaders'
import { isInView } from './visibility'

export type Renderer = {
  render: (pose: Pose, hasBlur: boolean) => void
  // Последний кадр: в нём виден только дисплей
  renderDisplay: (pose: Pose) => void
  dispose: () => void
}

type Part = { name: GroupName; start: number; end: number }
type ProvokingVertex = { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL: (convention: number) => void }

const UNIT = { room: 0, atlas: 1, wallpaper: 2, shadowMap: 3, reflection: 4, blockers: 5, camera: 6, botanical: 7, marble: 8, plaster: 9, bark: 10, bouquet: 11 } as const
const PASS = { scene: 0, shadow: 1, mirror: 2, bouquet: 3 } as const
const ATTRIBUTES = [3, 3, 3, 1, 2]
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT
const SHADOW_SIZE = 1024
// Отражение размыто: на телефоне хватает вдвое меньшего, и читается оно уровнем ниже
const MIRROR = {
  full: { width: 320, height: 568, level: 1.82 },
  light: { width: 160, height: 284, level: 0.82 },
}
const MIRROR_LEVELS = 2
// Ширина картинки моря; blur — та, для которой подобрана размытость отражений
const COAST_WIDTH = { full: 4096, light: 2048, blur: 1774 }
// Букет для отражения в экране снимается один раз
const BOUQUET = { full: 1024, light: 512, center: [15, 22, 22] as Vector, reach: 14, half: 23.5, seconds: 8.35 }
// До этого камера смотрит только на цветы, после — только на дисплей
const MIRROR_SECONDS = [1.94, 12.57] as const
const BOTANY = '#define BOTANY\n'
const MOVING: GroupName[] = ['base', 'lid', 'book', 'journal', 'mug', 'pen', 'glasses']
const STANDING: GroupName[] = ['desk', 'terrace', 'parapet']
// Имена предметов в шейдере: по ним считаются мягкие тени под предметами
const CONTACTS = { baseItem: 'base', book: 'book', journal: 'journal', glasses: 'glasses', mug: 'mug', pen: 'pen' } as const

const placeOf = (name: GroupName): ItemName => (name === 'lenses' ? 'glasses' : name)
const distanceTo = ({ eye }: Pose, point: readonly number[]) => Math.hypot(...eye.map((x, i) => x - point[i]!))

// От ближнего к дальнему: точки, закрытые предметом впереди, видеокарта не считает
const sortParts = (parts: Part[], pose: Pose) =>
  [...parts].sort((a, b) => distanceTo(pose, pose.items[placeOf(a.name)]) - distanceTo(pose, pose.items[placeOf(b.name)]))

function findVisible(clusters: Cluster[], pose: Pose): Part[] {
  const distance = (center: Vector) => distanceTo(pose, center)
  return clusters
    .filter(({ center, radius }) => isInView(pose, center, radius))
    .sort((a, b) => distance(a.center) - distance(b.center))
    .map(({ start, end }) => ({ name: 'branches', start, end }))
}

// Взгляд на букет с этой точки
function lookAtBouquet(pose: Pose, eye: Vector): Pose {
  const [dx, dy, dz] = BOUQUET.center.map((value, i) => value - eye[i]!) as Vector
  const distance = Math.hypot(dx, dy, dz)
  const flat = Math.hypot(dx, dz)
  return {
    ...pose,
    eye,
    forward: [dx / distance, dy / distance, dz / distance],
    right: [-dz / flat, 0, dx / flat],
    up: [(-dx * dy) / (flat * distance), flat / distance, (-dz * dy) / (flat * distance)],
    lens: BOUQUET.half / distance,
    aspect: 1,
  }
}

// Глаз по ту сторону экрана ноутбука
function mirrorEye([x, y, z]: Vector, lid: number): Vector {
  const normalY = -Math.cos(lid)
  const normalZ = Math.sin(lid)
  const away = 2 * ((y - motion.screen[1]) * normalY + (z - motion.screen[2]) * normalZ)
  return [x, y - away * normalY, z - away * normalZ]
}

export function createRenderer(gl: WebGL2RenderingContext, mesh: Mesh, art: Art, isLight: boolean): Renderer {
  const gpu = createGpu(gl)
  try {
    return { ...build(mesh, art), dispose: gpu.dispose }
  } catch (error) {
    gpu.dispose()
    throw error
  }

  // Вершины и картинки после загрузки на видеокарту не держим: возвращённые функции их не используют
  function build({ vertices, indices, groups, clusters }: Mesh, { coast, dusk, petals, marble, plaster, bark }: Art): Omit<Renderer, 'dispose'> {
    const mirrorSize = isLight ? MIRROR.light : MIRROR.full
    const mirrorLevel = `#define MIRROR_LOD ${mirrorSize.level}\n`
    // Цветы отдельной программой: в ней не нужны материалы предметов, а предметам — вырезание по контуру лепестка
    const solid = gpu.program(TERRACE_VERTEX, TERRACE_FRAGMENT, mirrorLevel)
    const botany = gpu.program(TERRACE_VERTEX, TERRACE_FRAGMENT, mirrorLevel + BOTANY)
    const solidShadow = gpu.program(TERRACE_VERTEX, SHADOW_FRAGMENT)
    const botanyShadow = gpu.program(TERRACE_VERTEX, SHADOW_FRAGMENT, BOTANY)
    const backdrop = gpu.program(SCREEN_VERTEX, COAST_FRAGMENT)
    uploadMesh(vertices, indices)
    uploadPicture(UNIT.room, coast)
    uploadPicture(UNIT.atlas, createAtlas(isLight))
    uploadPicture(UNIT.wallpaper, dusk)
    uploadPicture(UNIT.botanical, petals)
    uploadPicture(UNIT.marble, marble)
    uploadTile(UNIT.plaster, plaster)
    uploadTile(UNIT.bark, bark)
    const camera = createCamera(gl, gpu, UNIT.camera)
    const sun = createShadowMap()
    const flowerShade = createFlowerShade()
    const mirror = createMirror(mirrorSize)
    const portrait = createPortrait(isLight ? BOUQUET.light : BOUQUET.full)
    for (const { program, at } of [solid, botany, solidShadow, botanyShadow, backdrop]) {
      gl.useProgram(program)
      for (const name of ['room', 'atlas', 'wallpaper', 'shadowMap', 'reflection', 'blockers', 'botanical', 'marble', 'plaster', 'bark', 'bouquet'] as const) gl.uniform1i(at(name), UNIT[name])
      gl.uniform2f(at('pivot'), motion.axle, motion.hinge)
      gl.uniform1f(at('roomScale'), Math.log2((isLight ? COAST_WIDTH.light : COAST_WIDTH.full) / COAST_WIDTH.blur))
    }
    chooseFirstVertex()
    gl.enable(gl.DEPTH_TEST)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    gl.clearColor(0, 0, 0, 0)
    const pick = (names: GroupName[]) => groups.filter(({ name }) => names.includes(name))
    const moving = pick(MOVING)
    const vase = pick(['vase'])
    const petal = pick(['petal'])
    const branches = pick(['branches'])
    const standing = pick(STANDING)
    const lenses = pick(['lenses'])
    const display = pick(['lid'])
    let shadowTime = -1
    let hasFlowerShade = false
    let portraitAspect = 0

    // Программа уже выбрана
    function drawParts(parts: Part[], { at, setFloat }: Program, pose: Pose) {
      for (const { name, start, end } of parts) {
        const item = placeOf(name)
        if (pose.hidden.has(item)) continue
        gl.uniform4fv(at('model'), pose.items[item])
        setFloat('tilt', item === 'petal' ? pose.petalTilt : (pose.tilts[item] ?? 0))
        setFloat('pitch', item === 'petal' ? pose.petalPitch : 0)
        setFloat('lid', item === 'lid' ? pose.lid : -1)
        gl.drawElements(gl.TRIANGLES, end - start, gl.UNSIGNED_INT, start * Uint32Array.BYTES_PER_ELEMENT)
      }
    }

    function drawShade(parts: Part[], shadow: Program, pose: Pose) {
      gl.useProgram(shadow.program)
      shadow.setInteger('pass', PASS.shadow)
      shadow.setFloat('time', pose.time)
      drawParts(parts, shadow, pose)
    }

    // Тень от веток и вазы рисуется один раз: веток в сцене больше, чем всего остального, а качаются они едва заметно
    function keepFlowerShade(pose: Pose) {
      if (hasFlowerShade) return
      hasFlowerShade = true
      gl.bindFramebuffer(gl.FRAMEBUFFER, flowerShade)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      drawShade(vase, solidShadow, pose)
      drawShade(branches, botanyShadow, pose)
    }

    function castShadow(pose: Pose) {
      const time = Math.min(pose.time, motion.settled)
      if (shadowTime === time) return
      shadowTime = time
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE)
      keepFlowerShade(pose)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, flowerShade)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sun)
      gl.blitFramebuffer(0, 0, SHADOW_SIZE, SHADOW_SIZE, 0, 0, SHADOW_SIZE, SHADOW_SIZE, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, sun)
      drawShade(moving, solidShadow, pose)
      drawShade(petal, botanyShadow, pose)
    }

    function drawObjects(parts: Part[], program: Program, pose: Pose, pass: number) {
      gl.useProgram(program.program)
      program.setInteger('pass', pass)
      drawParts(parts, program, pose)
    }

    function reflect(pose: Pose) {
      const { width, height } = mirror.fit(pose.aspect)
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame)
      bindTexture(UNIT.reflection, mirror.blank)
      gl.viewport(0, 0, width, height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      drawObjects(sortParts([...moving, ...vase], pose), solid, pose, PASS.mirror)
      drawObjects(petal, botany, pose, PASS.mirror)
      bindTexture(UNIT.reflection, mirror.image)
      gl.generateMipmap(gl.TEXTURE_2D)
    }

    function keepPortrait(pose: Pose) {
      if (portraitAspect === pose.aspect) return
      portraitAspect = pose.aspect
      const { eye, lid } = motion.frame(BOUQUET.seconds, pose.aspect)
      // Настоящее зеркало показало бы изнанку букета, и цветы в экране казались бы чужими.
      // Поэтому снимок — со стороны зрителя, а место в экране — как у отражения
      const view = lookAtBouquet(pose, eye)
      const reflected = lookAtBouquet(pose, mirrorEye(eye, lid))
      aim(solid, view)
      aim(botany, view)
      gl.bindFramebuffer(gl.FRAMEBUFFER, portrait.frame)
      bindTexture(UNIT.bouquet, portrait.blank)
      gl.viewport(0, 0, portrait.size, portrait.size)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      drawObjects(vase, solid, view, PASS.bouquet)
      const near = clusters.filter(({ center, radius }) => Math.hypot(center[0] - BOUQUET.center[0], center[2] - BOUQUET.center[2]) < BOUQUET.reach + radius)
      drawObjects(near.map(({ start, end }) => ({ name: 'branches', start, end })), botany, view, PASS.bouquet)
      bindTexture(UNIT.bouquet, portrait.image)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.useProgram(solid.program)
      gl.uniform3fv(solid.at('bouquetRight'), reflected.right)
      gl.uniform3fv(solid.at('bouquetUp'), reflected.up)
    }

    // Море после предметов: закрытые ими точки не считаются. Включена проверка глубины «не дальше»
    function drawBackdrop(pose: Pose) {
      look(backdrop, pose)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    function drawScene(pose: Pose) {
      drawObjects(sortParts([...moving, ...vase], pose), solid, pose, PASS.scene)
      drawObjects([...petal, ...findVisible(clusters, pose)], botany, pose, PASS.scene)
      // Столешница после предметов: под ними её точки не считаются. Где предмет её касается, видна она
      gl.depthFunc(gl.LEQUAL)
      drawObjects(standing, solid, pose, PASS.scene)
      drawBackdrop(pose)
      gl.depthFunc(gl.LESS)
      gl.useProgram(solid.program)
      // Стёкла прозрачные, поэтому последними
      gl.enable(gl.BLEND)
      drawParts(lenses, solid, pose)
      gl.disable(gl.BLEND)
    }

    function render(pose: Pose, hasBlur: boolean) {
      castShadow(pose)
      if (pose.lid > 0) keepPortrait(pose)
      aim(solid, pose)
      aim(botany, pose)
      if (pose.time > MIRROR_SECONDS[0] && pose.time < MIRROR_SECONDS[1]) reflect(pose)
      const width = gl.drawingBufferWidth
      const height = gl.drawingBufferHeight
      if (camera) camera.begin(width, height)
      else gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, width, height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      drawScene(pose)
      camera?.finish(pose.time, hasBlur ? 1 : 0)
    }

    function renderDisplay(pose: Pose) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      aim(solid, pose)
      drawObjects(display, solid, pose, PASS.scene)
    }

    return { render, renderDisplay }
  }

  // Материал один на весь треугольник, поэтому вершина для flat любая. С последней, как принято в WebGL,
  // Metal вынужден перестраивать индексы
  function chooseFirstVertex() {
    const extension = gl.getExtension('WEBGL_provoking_vertex') as ProvokingVertex | null
    extension?.provokingVertexWEBGL(extension.FIRST_VERTEX_CONVENTION_WEBGL)
  }

  function bindTexture(unit: number, texture: WebGLTexture) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
  }

  function createTexture(unit: number, minFilter: number): WebGLTexture {
    const texture = gpu.texture()
    bindTexture(unit, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter)
    return texture
  }

  function uploadPicture(unit: number, picture: HTMLImageElement | HTMLCanvasElement) {
    createTexture(unit, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  function uploadTile(unit: number, picture: HTMLImageElement) {
    uploadPicture(unit, picture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
  }

  function uploadMesh(vertices: Float32Array, indices: Uint32Array) {
    gl.bindVertexArray(gpu.vertexArray())
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer())
    gl.bufferData(gl.ARRAY_BUFFER, vertices as Float32Array<ArrayBuffer>, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.buffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices as Uint32Array<ArrayBuffer>, gl.STATIC_DRAW)
    let offset = 0
    ATTRIBUTES.forEach((size, location) => {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * FLOAT_BYTES, offset)
      offset += size * FLOAT_BYTES
    })
  }

  function requireFrame() {
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала кадр для террасы')
  }

  function attachDepth(texture: WebGLTexture): WebGLFramebuffer {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    const frame = gpu.framebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    requireFrame()
    return frame
  }

  // Одна карта читается дважды: со сравнением для тени и как глубина, чтобы найти её мягкость
  function createShadowMap(): WebGLFramebuffer {
    const depth = createTexture(UNIT.shadowMap, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    const frame = attachDepth(depth)
    const raw = gl.createSampler()
    gl.samplerParameteri(raw, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.samplerParameteri(raw, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    bindTexture(UNIT.blockers, depth)
    gl.bindSampler(UNIT.blockers, raw)
    return frame
  }

  // Готовая тень веток: из неё копируется начало каждой карты теней
  function createFlowerShade(): WebGLFramebuffer {
    return attachDepth(createTexture(UNIT.camera, gl.NEAREST))
  }

  // Пропорции отражения — как у экрана, число точек всегда одно
  function createMirror(size: { width: number; height: number }) {
    // Пока отражение рисуется, читать его нельзя
    const blank = createTexture(UNIT.reflection, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    const image = createTexture(UNIT.reflection, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, MIRROR_LEVELS)
    const frame = gpu.framebuffer()
    const depth = gpu.renderbuffer()
    let width = 0
    let height = 0

    function fit(aspect: number) {
      const stretch = Math.sqrt(Math.max(1, aspect / motion.phoneAspect))
      const [w, h] = [Math.round(size.width * stretch), Math.round(size.height / stretch)]
      if (w !== width || h !== height) allocate(w, h)
      return { width, height }
    }

    function allocate(w: number, h: number) {
      width = w
      height = h
      bindTexture(UNIT.reflection, image)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
      requireFrame()
    }

    return { frame, image, blank, fit }
  }

  function createPortrait(size: number) {
    const blank = createTexture(UNIT.bouquet, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    const image = createTexture(UNIT.bouquet, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.generateMipmap(gl.TEXTURE_2D)
    const frame = gpu.framebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    gl.bindRenderbuffer(gl.RENDERBUFFER, gpu.renderbuffer())
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING))
    requireFrame()
    return { frame, image, blank, size }
  }

  // Откуда и куда смотрит камера
  function look({ program, at }: Program, pose: Pose) {
    gl.useProgram(program)
    gl.uniform3fv(at('forward'), pose.forward)
    gl.uniform3fv(at('rightAxis'), pose.right)
    gl.uniform3fv(at('upAxis'), pose.up)
    gl.uniform2f(at('lens'), pose.lens * pose.aspect, pose.lens)
    gl.uniform1f(at('time'), pose.time)
  }

  function aim(program: Program, pose: Pose) {
    const { at, setFloat } = program
    look(program, pose)
    gl.uniform3fv(at('eye'), pose.eye)
    gl.uniform1f(at('focusDistance'), pose.focusDistance)
    gl.uniform2f(at('resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight)
    for (const [name, item] of Object.entries(CONTACTS)) {
      const [x, y, z] = pose.items[item]
      gl.uniform4f(at(name), x, y, z, Number(!pose.hidden.has(item)))
    }
    setFloat('power', pose.power)
    setFloat('dark', pose.dark)
    setFloat('glow', pose.glow)
  }
}
