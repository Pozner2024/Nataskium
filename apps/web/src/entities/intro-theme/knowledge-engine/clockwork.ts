import { GRAPHICS_OPTIONS, isSoftware } from '../stage/device'
import { createGpu } from '../stage/gpu'
import { smooth, TAU } from './motion'

const TURN_MS = 260
const DEGREES = 360

// Окна между неподвижными мостами, осями и соседними колёсами в координатах clockwork.webp.
const wheels = [
  {
    x: 89, y: 704, degrees: -2, bounds: [0, 378, 430, 563],
    aperture: `
      M0 386 C151 356 313 436 385 579 Q469 770 334 941 H0 Z
      M0 448 Q76 440 143 455 C177 463 159 484 137 520 Q72 635 0 612 Z
      M227 490 C290 529 345 603 355 681 Q359 704 326 700 C176 689 134 674 171 567 Q202 477 227 490 Z
      M0 815 C91 773 117 867 171 941 H0 Z
      M231 941 Q122 743 216 747 L326 754 Q370 757 348 813 Q323 892 250 941 Z
      M16 704 a73 73 0 1 0 146 0 a73 73 0 1 0 -146 0`,
  },
  {
    x: 199, y: 409, degrees: 4, bounds: [45, 237, 320, 330],
    aperture: `
      M144 252 C154 319 185 338 210 340 Q258 352 256 430 L291 457 L308 471 L357 495 V250 Z
      M74 459 Q92 498 135 508 L121 534 Q77 517 53 454 Z
      M201 519 Q229 517 251 504 L268 526 Q235 556 185 561 Z`,
  },
  {
    x: 1553, y: 196, degrees: 2, bounds: [1170, 0, 435, 535],
    aperture: `
      M1352 0 Q1309 31 1284 66 L1255 36 L1221 80 L1270 102
      C1170 348 1420 527 1570 502 L1594 478 Q1507 479 1427 422
      Q1464 350 1523 296 L1492 266 Q1441 340 1405 371
      Q1391 325 1362 340 L1340 353 Q1256 241 1307 137
      L1463 199 L1477 155 L1348 99 Q1316 85 1416 0 Z`,
  },
  {
    x: 1494, y: 564, degrees: -4.5, bounds: [1356, 475, 145, 221],
    aperture: `
      M1412 484 Q1450 505 1469 507 Q1424 520 1425 562 L1454 558 L1454 592
      L1429 599 Q1444 629 1477 632 L1489 689 Q1362 666 1367 552 Q1370 504 1412 484 Z`,
  },
]

const VERTEX = `
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`

const FRAGMENT = `
uniform sampler2D photo, apertures;
uniform vec2 plateSize, centers[4];
uniform vec4 angles;
out vec4 color;
void main() {
  vec2 p = vec2(gl_FragCoord.x, plateSize.y - gl_FragCoord.y);
  vec4 originalMask = texture(apertures, p / plateSize);
  float best = 0.;
  vec3 original = texture(photo, p / plateSize).rgb;
  vec2 source = p;
  for (int i = 0; i < 4; i++) {
    if (abs(angles[i]) < 0.000001) continue;
    float a = -angles[i];
    vec2 d = p - centers[i];
    vec2 moved = centers[i] + mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    // Весь зуб и запас фона вокруг него поворачиваются как жёсткая деталь.
    // Смешивание только за её пределами, а не разные углы по ширине зуба.
    float weight = smoothstep(.08, .92, max(originalMask[i], texture(apertures, moved / plateSize)[i]));
    if (weight <= best) continue;
    vec3 displaced = texture(photo, moved / plateSize).rgb;
    bool ruby = original.r > original.g * 1.22 && original.b > original.g * 1.12;
    bool brass = displaced.r - displaced.b > .07 && displaced.r - displaced.g > .02 && displaced.g - displaced.b > .025;
    if (ruby && !brass) continue;
    best = weight;
    source = moved;
  }
  color = vec4(mix(original, texture(photo, source / plateSize).rgb, best), 1.);
}`

// Маски выделяют материал колеса, а не всю фотографию в его прямоугольнике.
// Запас в несколько пикселей вокруг контура сохраняет форму зубьев и спиц при повороте.
export function makeApertures(width: number, height: number, plate: HTMLImageElement) {
  const mask = document.createElement('canvas')
  mask.width = Math.ceil(width / 2)
  mask.height = Math.ceil(height / 2)
  const ctx = mask.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const { width: w, height: h } = mask
  ctx.drawImage(plate, 0, 0, w, h)
  const photo = ctx.getImageData(0, 0, w, h).data
  const pixels = new Uint8Array(w * h * 4)
  const material = new Uint8Array(w * h)
  const padded = new Uint8Array(w * h)
  const RADIUS = 2
  for (const [channel, wheel] of wheels.entries()) {
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.scale(w / width, h / height)
    const path = new Path2D(wheel.aperture)
    ctx.fill(path, 'evenodd')
    ctx.lineWidth = 8
    ctx.stroke(path)
    ctx.restore()
    const [left, top, spanX, spanY] = wheel.bounds as [number, number, number, number]
    const x0 = Math.max(0, Math.floor(left / 2) - 6)
    const y0 = Math.max(0, Math.floor(top / 2) - 6)
    const x1 = Math.min(w, Math.ceil((left + spanX) / 2) + 6)
    const y1 = Math.min(h, Math.ceil((top + spanY) / 2) + 6)
    // Маска нужна только внутри окна колеса, не копируем весь холст при каждом чтении.
    const apertureWidth = x1 - x0
    const aperture = ctx.getImageData(x0, y0, apertureWidth, y1 - y0).data
    material.fill(0)
    padded.fill(0)
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x, j = i * 4
        const local = ((y - y0) * apertureWidth + x - x0) * 4
        if (aperture[local + 3]! < 100) continue
        if (channel === 1) {
          const distance = Math.hypot((x + 0.5) * width / w - wheel.x, (y + 0.5) * height / h - wheel.y)
          if (distance < 66 || distance > 154) continue
        }
        const r = photo[j]!, g = photo[j + 1]!, b = photo[j + 2]!
        const brass = r > 48 && r - b > 18 && r - g > 5 && g - b > 7
        const steel = g > 49 && Math.abs(r - b) < 38 && Math.abs(g - b) < 25 && Math.abs(r - g) < 26
        if (channel === 1 ? steel : brass) material[i] = 255
      }
    }
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x
        for (let dx = -RADIUS; dx <= RADIUS; dx++) {
          if (x + dx < 0 || x + dx >= w || !material[i + dx]) continue
          padded[i] = 255
          break
        }
      }
    }
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x
        for (let dy = -RADIUS; dy <= RADIUS; dy++) {
          if (y + dy < 0 || y + dy >= h || !padded[i + dy * w]) continue
          pixels[i * 4 + channel] = 255
          break
        }
      }
    }
  }
  return { width: w, height: h, pixels }
}

function createRenderer(canvas: HTMLCanvasElement, plate: HTMLImageElement) {
  const gl = canvas.getContext('webgl2', { ...GRAPHICS_OPTIONS, alpha: true, antialias: false, preserveDrawingBuffer: true })
  if (!gl) return null
  const gpu = createGpu(gl)
  if (isSoftware(gl)) {
    gpu.dispose()
    return null
  }
  try {
    const { width, height } = canvas
    const mask = makeApertures(width, height, plate)
    if (!mask) throw new Error('Маски часов недоступны')
    const { program, at } = gpu.program(VERTEX, FRAGMENT)
    gl.useProgram(program)
    gl.bindVertexArray(gpu.vertexArray())
    function bind(unit: number) {
      gl!.activeTexture(gl!.TEXTURE0 + unit)
      gl!.bindTexture(gl!.TEXTURE_2D, gpu.texture())
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    }
    bind(0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate)
    bind(1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mask.width, mask.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, mask.pixels)
    gl.uniform1i(at('photo'), 0)
    gl.uniform1i(at('apertures'), 1)
    gl.uniform2f(at('plateSize'), width, height)
    gl.uniform2fv(at('centers[0]'), new Float32Array(wheels.flatMap(({ x, y }) => [x, y])))
    gl.viewport(0, 0, width, height)
    function draw(angles: Float32Array, wheel?: (typeof wheels)[number]) {
      if (gl!.isContextLost()) return
      gl!.uniform4fv(at('angles'), angles)
      if (wheel) {
        const [left, top, w, h] = wheel.bounds as [number, number, number, number]
        gl!.enable(gl!.SCISSOR_TEST)
        const pad = 32
        const x = Math.max(0, left - pad)
        const y = Math.max(0, top - pad)
        const right = Math.min(width, left + w + pad)
        const bottom = Math.min(height, top + h + pad)
        gl!.scissor(x, height - bottom, right - x, bottom - y)
      }
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
      gl!.disable(gl!.SCISSOR_TEST)
    }
    return { draw, dispose: () => gpu.dispose() }
  } catch {
    gpu.dispose()
    return null
  }
}

export function createClockwork(canvas: HTMLCanvasElement, plate: HTMLImageElement) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const angles = new Float32Array(wheels.length)
  const positions = wheels.map(() => 0)
  const renderer = reduced.matches ? null : createRenderer(canvas, plate)
  let next = 0
  let frame = 0
  let lost = false

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  function reset() {
    stop()
    next = 0
    positions.fill(0)
    angles.fill(0)
    renderer?.draw(angles)
  }

  function answer() {
    if (!renderer || lost || reduced.matches || document.hidden) return
    stop()
    const index = next
    const wheel = wheels[index]!
    next = (next + 1) % wheels.length
    const from = positions[index]!
    const to = from < 0.5 ? 1 : 0
    const started = performance.now()

    function tick(now: number) {
      frame = 0
      if (lost || reduced.matches || document.hidden) return
      const progress = (now - started) / TURN_MS
      positions[index] = from + (to - from) * smooth(0, 1, progress)
      angles[index] = positions[index] * wheel.degrees * TAU / DEGREES
      renderer?.draw(angles, wheel)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  renderer?.draw(angles)
  const onLost = () => { lost = true; stop(); canvas.style.visibility = 'hidden' }
  canvas.addEventListener('webglcontextlost', onLost)
  function dispose() {
    stop()
    canvas.removeEventListener('webglcontextlost', onLost)
    renderer?.dispose()
  }
  return { answer, stop, reset, dispose }
}
