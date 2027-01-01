// Стол на видеокарте: карта теней, отражение в столешнице, сцена и размытие
import { createGpu, type Program } from '../stage/gpu'
import type { Art } from './art'
import { createAtlas, createWallpaper } from './artwork'
import { createCamera } from './camera'
import { STRIDE, type Group, type Mesh } from './geometry'
import { motion, type ItemName, type Pose } from './motion'
import { DESK_FRAGMENT, DESK_VERTEX, ROOM_FRAGMENT, SCREEN_VERTEX, SHADOW_FRAGMENT } from './shaders'

export type Renderer = {
  render: (pose: Pose, hasBlur: boolean) => void
  // Последний кадр: в нём виден только дисплей
  renderDisplay: (pose: Pose) => void
  dispose: () => void
}

type ProvokingVertex = { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL: (convention: number) => void }

const UNIT = { room: 0, atlas: 1, wallpaper: 2, shadowMap: 3, reflection: 4, blockers: 5, camera: 6 } as const
const PASS = { scene: 0, shadow: 1, mirror: 2 } as const
const ATTRIBUTES = [3, 3, 3, 1, 2]
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT
const SHADOW_SIZE = 1024
// Отражение размыто: на телефоне хватает вдвое меньшего, и читается оно уровнем ниже
const MIRROR = {
  full: { width: 320, height: 568, level: 1.82 },
  light: { width: 160, height: 284, level: 0.82 },
}
const MIRROR_LEVELS = 2
// Предметы стоят, тень больше не меняется
const SETTLED_SECONDS = 4.7
// Растение уже за спиной камеры
const PLANT_GONE_SECONDS = 7.5
// Дисплей закрыл стол: отражение не видно
const MIRROR_GONE_SECONDS = 10.1

// От ближнего к дальнему: точки, закрытые предметом впереди, видеокарта не считает
function sortByDistance(groups: Group[], { items, eye }: Pose): Group[] {
  const distance = ({ name }: Group) => Math.hypot(...eye.map((x, i) => x - items[name][i]!))
  return [...groups].sort((a, b) => distance(a) - distance(b))
}

export function createRenderer(gl: WebGL2RenderingContext, mesh: Mesh, art: Art, isLight: boolean, canBlur = true): Renderer {
  const gpu = createGpu(gl)
  try {
    return { ...build(mesh, art), dispose: gpu.dispose }
  } catch (error) {
    gpu.dispose()
    throw error
  }

  // Вершины и картинки после загрузки на видеокарту не держим: возвращённые функции их не используют
  function build({ vertices, indices, groups }: Mesh, { room, lake, leaves }: Art): Omit<Renderer, 'dispose'> {
    const mirrorSize = isLight ? MIRROR.light : MIRROR.full
    const desk = gpu.program(DESK_VERTEX, DESK_FRAGMENT, `#define MIRROR_LOD ${mirrorSize.level}`)
    const shadow = gpu.program(DESK_VERTEX, SHADOW_FRAGMENT)
    const backdrop = gpu.program(SCREEN_VERTEX, ROOM_FRAGMENT)
    uploadMesh(vertices, indices)
    uploadPicture(UNIT.room, room)
    uploadPicture(UNIT.atlas, createAtlas(leaves, isLight))
    uploadPicture(UNIT.wallpaper, createWallpaper(lake))
    const camera = createCamera(gl, gpu, UNIT.camera, canBlur)
    const sun = createShadowMap()
    const mirror = createMirror(mirrorSize)
    gl.useProgram(backdrop.program)
    gl.uniform1i(backdrop.at('room'), UNIT.room)
    gl.useProgram(desk.program)
    for (const name of ['room', 'atlas', 'wallpaper', 'shadowMap', 'reflection', 'blockers'] as const) gl.uniform1i(desk.at(name), UNIT[name])
    for (const { program, at } of [desk, shadow]) {
      gl.useProgram(program)
      gl.uniform2f(at('pivot'), motion.axle, motion.hinge)
    }
    chooseFirstVertex()
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)
    const pick = (isPicked: (name: ItemName) => boolean) => groups.filter(({ name }) => isPicked(name))
    const items = pick((name) => name !== 'desk' && name !== 'plant')
    const aboveDesk = pick((name) => name !== 'desk')
    const tabletop = pick((name) => name === 'desk')
    const display = pick((name) => name === 'lid')
    let shadowTime = -1

    function drawGroups(parts: Group[], { at }: Program, pose: Pose) {
      for (const { name, start, end } of parts) {
        const placement = pose.items[name]
        if (placement[1] >= pose.hiddenAbove || (name === 'plant' && pose.time > PLANT_GONE_SECONDS)) continue
        gl.uniform4fv(at('model'), placement)
        gl.uniform1f(at('tilt'), pose.tilt[name] ?? 0)
        gl.uniform1f(at('lid'), name === 'lid' ? pose.lid : -1)
        gl.drawElements(gl.TRIANGLES, end - start, gl.UNSIGNED_INT, start * Uint32Array.BYTES_PER_ELEMENT)
      }
    }

    function castShadow(pose: Pose) {
      const time = Math.min(pose.time, SETTLED_SECONDS)
      if (shadowTime === time) return
      shadowTime = time
      gl.bindFramebuffer(gl.FRAMEBUFFER, sun)
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.useProgram(shadow.program)
      shadow.setInteger('pass', PASS.shadow)
      drawGroups(items, shadow, pose)
    }

    // Программа стола уже выбрана и настроена на кадр
    function reflect(pose: Pose) {
      const { width, height } = mirror.fit(pose.aspect)
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame)
      bindTexture(UNIT.reflection, mirror.blank)
      gl.viewport(0, 0, width, height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      desk.setInteger('pass', PASS.mirror)
      drawGroups(items, desk, pose)
      bindTexture(UNIT.reflection, mirror.image)
      gl.generateMipmap(gl.TEXTURE_2D)
    }

    function drawBackdrop(pose: Pose) {
      gl.disable(gl.DEPTH_TEST)
      look(backdrop, pose)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enable(gl.DEPTH_TEST)
    }

    function render(pose: Pose, hasBlur: boolean) {
      castShadow(pose)
      aim(desk, pose)
      if (pose.time < MIRROR_GONE_SECONDS) reflect(pose)
      const width = gl.drawingBufferWidth
      const height = gl.drawingBufferHeight
      if (camera) camera.begin(width, height)
      else gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, width, height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      drawBackdrop(pose)
      gl.useProgram(desk.program)
      gl.uniform2f(desk.at('resolution'), width, height)
      desk.setInteger('pass', PASS.scene)
      drawGroups(sortByDistance(aboveDesk, pose), desk, pose)
      // Столешница последней: под предметами её точки не считаются. Где предмет её касается, видна она
      gl.depthFunc(gl.LEQUAL)
      drawGroups(tabletop, desk, pose)
      gl.depthFunc(gl.LESS)
      camera?.finish(pose.time, hasBlur ? 1 : 0)
    }

    function renderDisplay(pose: Pose) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      aim(desk, pose)
      desk.setInteger('pass', PASS.scene)
      drawGroups(display, desk, pose)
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
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала кадр для стола')
  }

  // Одна карта читается дважды: со сравнением для тени и как глубина, чтобы найти её мягкость
  function createShadowMap(): WebGLFramebuffer {
    const depth = createTexture(UNIT.shadowMap, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    const frame = gpu.framebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    requireFrame()
    const raw = gl.createSampler()
    gl.samplerParameteri(raw, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.samplerParameteri(raw, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    bindTexture(UNIT.blockers, depth)
    gl.bindSampler(UNIT.blockers, raw)
    return frame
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

  // Откуда и куда смотрит камера
  function look({ program, at }: Program, pose: Pose) {
    gl.useProgram(program)
    gl.uniform3fv(at('forward'), pose.forward)
    gl.uniform3fv(at('rightAxis'), pose.right)
    gl.uniform3fv(at('upAxis'), pose.up)
    gl.uniform2f(at('lens'), pose.lens * pose.aspect, pose.lens)
    gl.uniform1f(at('time'), pose.time)
  }

  function aim(desk: Program, pose: Pose) {
    const { at, setFloat } = desk
    const { mouse, book0, coaster, base } = pose.items
    look(desk, pose)
    gl.uniform3fv(at('eye'), pose.eye)
    gl.uniform1f(at('focusDistance'), pose.focusDistance)
    gl.uniform3f(at('mouse'), mouse[0], mouse[1], mouse[2])
    gl.uniform3f(at('books'), book0[0], book0[1], book0[2])
    gl.uniform3f(at('cup'), coaster[0], coaster[1], coaster[2])
    setFloat('baseHeight', base[1])
    setFloat('power', pose.power)
  }
}
