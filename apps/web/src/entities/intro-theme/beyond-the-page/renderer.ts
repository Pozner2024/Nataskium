// Библиотека на видеокарте: карта теней, отражение в столе, книга с буквами, комната и обработка кадра
import { createGpu, type Program } from '../stage/gpu'
import type { Vector } from '../stage/mesh'
import type { Art, PictureName, Shape } from './art'
import { buildBook, hasLooseLeaves, spineAt } from './book'
import { cameraAt, type Camera } from './camera'
import { countOf, lettersAt, usedLetters, type Letter } from './letters'
import { darkness, motion } from './motion'
import { COMMON, DEPTH, DUST, DUST_VERTEX, POST, ROOM, ROOM_VERTEX, SURFACE, VERTEX } from './shaders'
import { buildShelf } from './shelf'
import { MATERIAL, STRIDE, type Sheets } from './sheet'
import { add, cross, dot, smooth, unit } from './vector'

export type Renderer = {
  resize: (width: number, height: number) => void
  render: (seconds: number, hasBlur: boolean) => void
  dispose: () => void
}

type Mesh = { vao: WebGLVertexArrayObject; count: number; type: number }
type DynamicMesh = Mesh & { move: (vertices: number[]) => void; join: (indices: number[]) => void }
type Crowd = Mesh & { buffer: WebGLBuffer; places: Float32Array; used: number }
type Target = { texture: WebGLTexture; frame: WebGLFramebuffer }

const UNIT = { around: 0, front: 1, wood: 2, cloth: 3, weave: 4, print: 5, stamp: 6, shadow: 7, image: 8, mirror: 9, titles: 10 } as const
const TILES = ['wood', 'cloth', 'weave'] as const
const SHEETS = ['around', 'front', 'print', 'stamp', 'titles'] as const
// Чёрно-белым картинкам хватает одного канала: вчетверо меньше памяти
const GREY: readonly PictureName[] = ['cloth', 'print', 'stamp', 'titles']
// Телефону — меньше проб в тенях, отражении, размытии и сглаживании; книга и буквы те же
const BUDGET = {
  full: { samples: 4, shadow: 2048, mirror: 2, anisotropy: 8, taps: { BLOCKERS: 8, TAPS: 18, STREAKS: 7, ROOM_TAPS: 12, LENS_TAPS: 20 } },
  light: { samples: 2, shadow: 1024, mirror: 4, anisotropy: 4, taps: { BLOCKERS: 4, TAPS: 8, STREAKS: 3, ROOM_TAPS: 4, LENS_TAPS: 6 } },
}
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT
// Матрица буквы, золото и яркость
const PLACE_NUMBERS = 18
const PLACE_LOCATION = 3
// Буквы ниже этой высоты в точках рисуются упрощёнными
const SMALL_LETTER = 26
const GLOWS = 6
const MOTES = 150
const TABLE_TOP = -0.047
// Профиль столешницы: ближний край, дальний край с фаской, торец. Глубина, высота и нормаль
const TABLE = { sides: [-7.6, 18], profile: [[-10.4, 0, 0, 1], [8.9, 0, 0, 1], [9.02, -0.05, 0.7, 0.7], [9.06, -0.16, 1, 0], [9.06, -0.9, 1, 0]] } as const
// Лампа, от которой падают тени: то же место, что LAMP в шейдере
const LAMP: Vector = [6.2, 3.4, 5.4]
const VIEW = { near: 0.3, far: 90 }
const LAMP_VIEW = { near: 2.2, far: 16 }
const ROOM_BLUR = 0.0105
// Шкаф к этому моменту остаётся позади камеры
const SHELF_UNTIL = 2.25

function multiply(a: number[], b: number[]): number[] {
  return Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + a[k * 4 + (i % 4)]! * b[(i >> 2) * 4 + k]!, 0))
}

function projection({ eye, right, up, forward, tanX, tanY }: Camera, { near, far }: { near: number; far: number }): number[] {
  const [rx, ry, rz] = right
  const [ux, uy, uz] = up
  const [fx, fy, fz] = forward
  const view = [rx, ux, -fx, 0, ry, uy, -fy, 0, rz, uz, -fz, 0, -dot(right, eye), -dot(up, eye), dot(forward, eye), 1]
  return multiply([1 / tanX, 0, 0, 0, 0, 1 / tanY, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0], view)
}

function lampProjection(): number[] {
  const forward = unit([-0.72, -0.42, -0.58])
  const right = unit(cross(forward, [0, 0, 1]))
  return projection({ eye: LAMP, forward, right, up: cross(right, forward), tanX: 0.52, tanY: 0.42 }, LAMP_VIEW)
}

function tableVertices(): number[] {
  const { sides: [left, right], profile } = TABLE
  return profile.slice(1).flatMap((_, i) => ([[i, left], [i + 1, left], [i, right], [i, right], [i + 1, left], [i + 1, right]] as const).flatMap(([k, x]) => {
    const [y, z, ny, nz] = profile[k]!
    return [x, y, TABLE_TOP + z, 0, ny, nz, 0, 0, MATERIAL.table, 0]
  }))
}

function moteSeeds(): number[] {
  return Array.from({ length: MOTES * 4 }, (_, i) => {
    const value = Math.sin(i * 127.1 + 3.7) * 43758.5
    return value - Math.floor(value)
  })
}

export function createRenderer(gl: WebGL2RenderingContext, art: Art, isLight: boolean): Renderer {
  const gpu = createGpu(gl)
  try {
    return { ...build(art), dispose: gpu.dispose }
  } catch (error) {
    gpu.dispose()
    throw error
  }

  // Картинки после загрузки на видеокарту не держим: возвращённые функции их не используют
  function build({ pictures, letters: shapes }: Art): Omit<Renderer, 'dispose'> {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Видеокарта не рисует в буфер с запасом яркости')
    const anisotropic = gl.getExtension('EXT_texture_filter_anisotropic')
    const budget = isLight ? BUDGET.light : BUDGET.full
    const taps = Object.entries(budget.taps).map(([name, value]) => `#define ${name} ${value}\n`).join('')
    // Программа на каждый материал: общая со всеми ветками телефону не по силам
    const surface = (material: number, extra = '') => gpu.program(VERTEX, COMMON + SURFACE, `${taps}#define MATERIAL ${material}\n${extra}`)
    const materials = Object.values(MATERIAL).map((material) => surface(material, material === MATERIAL.gold ? '#define LETTER\n' : ''))
    const gold = materials[MATERIAL.gold]!
    const bookDepth = gpu.program(VERTEX, DEPTH)
    const letterDepth = gpu.program(VERTEX, DEPTH, '#define LETTER\n')
    const room = gpu.program(ROOM_VERTEX, COMMON + ROOM, taps)
    const dust = gpu.program(DUST_VERTEX, DUST)
    const post = gpu.program(ROOM_VERTEX, POST, taps)

    for (const name of TILES) uploadPicture(name, pictures[name], gl.REPEAT)
    for (const name of SHEETS) uploadPicture(name, pictures[name], gl.CLAMP_TO_EDGE)
    const lampView = lampProjection()
    const shadowFrame = createShadowMap(budget.shadow)
    const image = createTarget(UNIT.image)
    const mirror = createTarget(UNIT.mirror)
    const mirrorDepth = gpu.renderbuffer()
    const sampled = { frame: gpu.framebuffer(), color: gpu.renderbuffer(), depth: gpu.renderbuffer() }

    const book = createDynamicMesh()
    const shelfSheets = buildShelf()
    const shelf = ([MATERIAL.shelf, MATERIAL.spine] as const).map((material) => ({ material, mesh: createMesh(shelfSheets.vertices, shelfSheets.indices[material]!) }))
    const table = createMesh(tableVertices())
    const motes = createMesh(moteSeeds(), undefined, [4])
    const empty = gpu.vertexArray()
    const crowds = new Map(usedLetters.map((char) => {
      const form = shapes.get(char)
      if (!form) throw new Error('Нет сетки буквы')
      return [char, { near: createCrowd(form.near, countOf(char)), far: createCrowd(form.far, countOf(char)) }] as const
    }))

    const samples = Math.min(budget.samples, ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES).slice(0, 1))
    let [width, height] = [1, 1]
    let bookPose = ''
    let bookShape = ''
    let bookSheets: Sheets | undefined
    let shadowPose = ''
    let bookParts: { material: number; start: number; count: number }[] = []
    gl.clearDepth(1)

    function mirrorSize() {
      return [width, height].map((side) => Math.max(1, Math.floor(side / budget.mirror))) as [number, number]
    }

    function resize(w: number, h: number) {
      ;[width, height] = [w, h]
      allocate(image, UNIT.image, w, h)
      requireFrame()
      const [mw, mh] = mirrorSize()
      allocate(mirror, UNIT.mirror, mw, mh)
      gl.bindRenderbuffer(gl.RENDERBUFFER, mirrorDepth)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, mw, mh)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirrorDepth)
      requireFrame()
      gl.bindFramebuffer(gl.FRAMEBUFFER, sampled.frame)
      for (const [buffer, format, attachment] of [[sampled.color, gl.RGBA16F, gl.COLOR_ATTACHMENT0], [sampled.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer)
      }
      requireFrame()
    }

    function render(seconds: number, hasBlur: boolean) {
      const camera = cameraAt(seconds, width / height)
      const letters = lettersAt(seconds, width / height)
      const view = projection(camera, VIEW)
      const isRoomVisible = darkness(seconds) < 1
      const arePrintedFlying = seconds >= motion.lines.from[0]
      placeLetters(letters, camera)
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      if (isRoomVisible) {
        poseBook(seconds)
        drawShadows(seconds, arePrintedFlying)
      }
      const aim = createAim(seconds, camera, letters)
      if (isRoomVisible) drawMirror(aim, view, arePrintedFlying)
      gl.bindFramebuffer(gl.FRAMEBUFFER, sampled.frame)
      gl.viewport(0, 0, width, height)
      gl.clearColor(0, 0, 0, 0.6)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      aim(gold, view, false)
      drawLetters()
      if (isRoomVisible) {
        drawBook((program) => aim(program, view, false))
        if (seconds < SHELF_UNTIL) shelf.forEach(({ material, mesh }) => drawSurface(material, mesh))
        drawSurface(MATERIAL.table, table)
        drawRoom(seconds, camera)
        drawDust(seconds, camera, view)
      }
      finishFrame(seconds, hasBlur)

      function drawSurface(material: number, mesh: Mesh) {
        aim(materials[material]!, view, false)
        draw(mesh)
      }
    }

    // Книга неподвижна до раскрытия и после того, как улёгся последний лист
    function poseBook(seconds: number) {
      const { from, settled } = motion.book
      const at = Math.min(settled, Math.max(from, seconds))
      if (String(at) === bookPose) return
      bookPose = String(at)
      const pose = hasLooseLeaves(at) ? 'open' : 'closed'
      bookSheets = buildBook(at, pose === bookShape ? bookSheets : undefined)
      const { vertices, indices } = bookSheets
      book.move(vertices)
      if (pose === bookShape) return
      bookShape = pose
      let start = 0
      bookParts = Object.entries(indices).map(([material, { length: count }]) => {
        const part = { material: Number(material), start, count }
        start += count
        return part
      })
      book.join(Object.values(indices).flat())
    }

    function drawBook(aim: (program: Program) => void) {
      for (const { material, start, count } of bookParts) {
        aim(materials[material]!)
        gl.bindVertexArray(book.vao)
        gl.drawElements(gl.TRIANGLES, count, book.type, start * Uint32Array.BYTES_PER_ELEMENT)
      }
    }

    function drawShadows(seconds: number, hasLetters: boolean) {
      const pose = hasLetters ? String(seconds) : bookPose
      if (pose === shadowPose) return
      shadowPose = pose
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame)
      gl.viewport(0, 0, budget.shadow, budget.shadow)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.useProgram(bookDepth.program)
      gl.uniformMatrix4fv(bookDepth.at('viewProjection'), false, lampView)
      draw(book)
      if (!hasLetters) return
      gl.useProgram(letterDepth.program)
      gl.uniformMatrix4fv(letterDepth.at('viewProjection'), false, lampView)
      drawLetters()
    }

    // Отражение в лаке: та же книга, перевёрнутая относительно стола
    function drawMirror(aim: ReturnType<typeof createAim>, view: number[], hasLetters: boolean) {
      const flipped = multiply(view, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 2 * TABLE_TOP, 1])
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame)
      gl.viewport(0, 0, ...mirrorSize())
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      drawBook((program) => aim(program, flipped, true))
      if (hasLetters) {
        aim(gold, flipped, true)
        drawLetters()
      }
      bindTexture(UNIT.mirror, mirror.texture)
      gl.generateMipmap(gl.TEXTURE_2D)
    }

    // Всё, что в этом кадре одинаково у всех поверхностей
    function createAim(seconds: number, camera: Camera, letters: Letter[]) {
      const { openness, x } = spineAt(seconds)
      const ahead = (place: Vector) => dot(add(place, camera.eye, -1), camera.forward)
      const line = letters.filter(({ isFirstLine }) => isFirstLine)
      const glows = Array.from({ length: GLOWS }, (_, k) => {
        const letter = line[Math.round(((k + 0.5) / GLOWS) * line.length - 0.5)]
        return letter ? [...letter.place, letter.gold * 0.085] : [0, 0, 99, 0]
      }).flat()
      const focus = focusOn()

      // Резкость переходит со страницы на взлетевшую строку, затем на середину тоннеля
      function focusOn() {
        const page = ahead([0.5 - 0.5 * openness, -0.7, 0.45])
        const middle = line[line.length >> 1]
        const near = middle ? Math.min(page, ahead(middle.place)) : page
        const risen = line.reduce((sum, { gold: k }) => sum + k, 0) / Math.max(1, line.length)
        const inTunnel = smooth(4.15, 5.25, seconds)
        return (page + (near - page) * 0.75 * risen) * (1 - inTunnel) + 8 * inTunnel
      }

      return function aim(program: Program, view: number[], isMirror: boolean) {
        const { at } = program
        const [ex, ey, ez] = camera.eye
        useScene(program, seconds, camera)
        for (const name of ['wood', 'cloth', 'weave', 'print', 'stamp', 'titles', 'shadow'] as const) program.setInteger(name, UNIT[name])
        // Пока отражение рисуется, читать его нельзя
        program.setInteger('mirror', isMirror ? UNIT.wood : UNIT.mirror)
        program.setInteger('reflected', Number(isMirror))
        program.setFloat('opened', smooth(0, 1, (openness - 0.45) / 0.55))
        program.setFloat('focus', focus)
        gl.uniform3f(at('eye'), ex, ey, isMirror ? 2 * TABLE_TOP - ez : ez)
        gl.uniform3fv(at('ahead'), camera.forward)
        gl.uniform2f(at('screen'), width, height)
        gl.uniform4f(at('foot'), x, -x - 1.18, 2.35, 1.18)
        gl.uniform4fv(at('letters'), glows)
        gl.uniformMatrix4fv(at('lampView'), false, lampView)
        gl.uniformMatrix4fv(at('viewProjection'), false, view)
      }
    }

    function useScene({ program, at, setFloat, setInteger }: Program, seconds: number, { eye }: Camera) {
      gl.useProgram(program)
      gl.uniform3fv(at('eye'), eye)
      setFloat('dark', darkness(seconds))
      setInteger('around', UNIT.around)
      setInteger('front', UNIT.front)
    }

    function drawRoom(seconds: number, camera: Camera) {
      useScene(room, seconds, camera)
      gl.uniform3fv(room.at('right'), camera.right)
      gl.uniform3fv(room.at('up'), camera.up)
      gl.uniform3fv(room.at('forward'), camera.forward)
      gl.uniform2f(room.at('lens'), camera.tanX, camera.tanY)
      room.setFloat('blur', ROOM_BLUR)
      gl.depthFunc(gl.LEQUAL)
      drawScreen()
      gl.depthFunc(gl.LESS)
    }

    function drawDust(seconds: number, { eye }: Camera, view: number[]) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.depthMask(false)
      gl.useProgram(dust.program)
      gl.uniformMatrix4fv(dust.at('viewProjection'), false, view)
      gl.uniform3fv(dust.at('eye'), eye)
      dust.setFloat('time', seconds + 20)
      dust.setFloat('scale', height / 700)
      dust.setFloat('dark', darkness(seconds))
      gl.bindVertexArray(motes.vao)
      gl.drawArrays(gl.POINTS, 0, MOTES)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    }

    // Сглаживание, размытие объектива, свечение и цвет плёнки
    function finishFrame(seconds: number, hasBlur: boolean) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sampled.frame)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, image.frame)
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT])
      bindTexture(UNIT.image, image.texture)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(post.program)
      post.setInteger('image', UNIT.image)
      post.setInteger('blurred', Number(hasBlur))
      post.setFloat('time', seconds)
      gl.uniform2f(post.at('screen'), width, height)
      drawScreen()
    }

    function placeLetters(letters: Letter[], { eye, forward, tanY }: Camera) {
      for (const { near, far } of crowds.values()) near.used = far.used = 0
      for (const { char, matrix, gold: k, light, place } of letters) {
        const crowd = crowds.get(char)!
        const distance = Math.max(0.1, dot(add(place, eye, -1), forward))
        const pixels = (Math.hypot(matrix[0]!, matrix[1]!, matrix[2]!) * height) / (2 * tanY * distance)
        const { places, used } = pixels < SMALL_LETTER ? crowd.far : crowd.near
        places.set(matrix, used * PLACE_NUMBERS)
        places[used * PLACE_NUMBERS + 16] = k
        places[used * PLACE_NUMBERS + 17] = light
        if (pixels < SMALL_LETTER) crowd.far.used++
        else crowd.near.used++
      }
      eachCrowd(({ buffer, places, used }) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, places, 0, used * PLACE_NUMBERS)
      })
    }

    // Одинаковые буквы рисуются одной пачкой: место, поворот и свет у каждой свои
    function drawLetters() {
      eachCrowd(({ vao, count, type, used }) => {
        gl.bindVertexArray(vao)
        gl.drawElementsInstanced(gl.TRIANGLES, count, type, 0, used)
      })
    }

    function eachCrowd(use: (crowd: Crowd) => void) {
      for (const { near, far } of crowds.values()) {
        for (const crowd of [near, far]) if (crowd.used) use(crowd)
      }
    }

    function draw({ vao, count, type }: Mesh) {
      gl.bindVertexArray(vao)
      if (type) gl.drawElements(gl.TRIANGLES, count, type, 0)
      else gl.drawArrays(gl.TRIANGLES, 0, count)
    }

    function drawScreen() {
      gl.bindVertexArray(empty)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    function bindTexture(unit: number, texture: WebGLTexture) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
    }

    function createTexture(unit: number, filter: number, wrap: number): WebGLTexture {
      const texture = gpu.texture()
      bindTexture(unit, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
      return texture
    }

    function uploadPicture(name: PictureName, picture: HTMLImageElement, wrap: number) {
      const isGrey = GREY.includes(name)
      createTexture(UNIT[name], gl.LINEAR_MIPMAP_LINEAR, wrap)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, isGrey ? gl.R8 : gl.RGBA8, isGrey ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, picture)
      gl.generateMipmap(gl.TEXTURE_2D)
      if (anisotropic) gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, budget.anisotropy)
    }

    function createShadowMap(size: number): WebGLFramebuffer {
      const depth = createTexture(UNIT.shadow, gl.NEAREST, gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
      const frame = gpu.framebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
      gl.drawBuffers([gl.NONE])
      gl.readBuffer(gl.NONE)
      requireFrame()
      return frame
    }

    function createTarget(unit: number): Target {
      return { texture: createTexture(unit, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE), frame: gpu.framebuffer() }
    }

    function allocate({ texture, frame }: Target, unit: number, w: number, h: number) {
      bindTexture(unit, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    }

    function requireFrame() {
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Видеокарта не создала буфер кадра')
    }

    function describe(parts: number[]) {
      const stride = parts.reduce((sum, size) => sum + size, 0) * FLOAT_BYTES
      let offset = 0
      parts.forEach((size, location) => {
        gl.enableVertexAttribArray(location)
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset)
        offset += size * FLOAT_BYTES
      })
    }

    function createMesh(vertices: number[], indices?: number[], parts = [3, 3, 4]): Mesh {
      const vao = gpu.vertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
      describe(parts)
      if (!indices) return { vao, count: vertices.length / STRIDE, type: 0 }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.buffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW)
      return { vao, count: indices.length, type: gl.UNSIGNED_INT }
    }

    function createDynamicMesh(): DynamicMesh {
      const vao = gpu.vertexArray()
      const [points, triangles] = [gpu.buffer(), gpu.buffer()]
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, points)
      describe([3, 3, 4])
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
      let numbers = new Float32Array()
      const mesh: DynamicMesh = {
        vao, count: 0, type: gl.UNSIGNED_INT,
        move(vertices) {
          gl.bindBuffer(gl.ARRAY_BUFFER, points)
          if (numbers.length !== vertices.length) numbers = new Float32Array(vertices.length)
          numbers.set(vertices)
          gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.DYNAMIC_DRAW)
        },
        join(indices) {
          gl.bindVertexArray(vao)
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW)
          mesh.count = indices.length
        },
      }
      return mesh
    }

    function createCrowd({ vertices, indices }: Shape, size: number): Crowd {
      const vao = gpu.vertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer())
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
      describe([3, 3])
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.buffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
      const places = new Float32Array(size * PLACE_NUMBERS)
      const buffer = gpu.buffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, places.byteLength, gl.DYNAMIC_DRAW)
      // Матрица занимает четыре места подряд, золото и яркость — пятое
      for (let k = 0; k < 5; k++) {
        gl.enableVertexAttribArray(PLACE_LOCATION + k)
        gl.vertexAttribPointer(PLACE_LOCATION + k, k < 4 ? 4 : 2, gl.FLOAT, false, PLACE_NUMBERS * FLOAT_BYTES, k * 4 * FLOAT_BYTES)
        gl.vertexAttribDivisor(PLACE_LOCATION + k, 1)
      }
      return { vao, count: indices.length, type: gl.UNSIGNED_SHORT, buffer, places, used: 0 }
    }

    return { resize, render }
  }
}
