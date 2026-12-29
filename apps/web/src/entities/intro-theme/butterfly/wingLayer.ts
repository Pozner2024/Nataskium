// Крылья поверх готовой страницы: последний кадр хранится на видеокарте, рисуются только бабочки и их тени
import type { Figure } from './figures'
import type { Film } from './film'
import { createGpu } from '../stage/gpu'

export type WingPose = {
  figure: Figure
  x: number
  y: number
  angle: number
  scale: number
  fold: number
  flex: number
  roll: number
  pitch: number
  lift: number
  color: number
}

export type WingLayer = {
  resize: (width: number, height: number, figures: Figure[]) => void
  // Бабочек из маски на странице нет, вместо них рисуются позы
  draw: (mask: number, poses: WingPose[]) => void
  dispose: () => void
}

const COLUMNS = 33
const ROWS = 28
const WING_VERTICES = COLUMNS * ROWS * 6
const SPRITE_COLUMNS = 4
const PASS = { page: 0, shadow: 1, wings: 2 } as const
// Блоки текстур 0–9 занимает сцена; после работы активным остаётся её блок с тенью крыльев
const UNIT = { sprites: 10, printed: 11, bare: 12 } as const
const SCENE_UNIT = 6

const VERTEX = `
uniform highp int pass;
uniform vec4 origin, pose;
uniform vec2 screen;
uniform vec3 joint;
uniform vec4 motion;
out vec2 local, paper;
out float light, height;
void main() {
  if (pass == 0) {
    local = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(local * 2. - 1., 0., 1.);
    return;
  }

  // Средняя полоса ряда — тело и усики; её края идут по прозрачному просвету между усиком и крылом
  int cell = gl_VertexID / 6, corner = gl_VertexID % 6;
  int col = cell % 33, row = cell / 33;
  float u = (corner == 1 || corner == 2 || corner == 4) ? 1. : 0.;
  float v = (float(row) + float(corner == 2 || corner >= 4)) / 28.;
  float side = sign(float(col - 16));
  float seam = joint.y + max(0., joint.z - v) * .82;
  float x = joint.x + mix(-seam, seam, u);
  if (col < 16) x = (joint.x - seam) * (float(col) + u) / 16.;
  if (col > 16) x = mix(joint.x + seam, 1., (float(col - 17) + u) / 16.);
  local = vec2(x, v);
  paper = (origin.xy + (local - .5) * origin.zw) / screen;
  paper.y = 1. - paper.y;

  float reach = abs(side) * max(0., abs(x - joint.x) - joint.y);
  float bend = motion.x * (1.065 - .21 * v) + motion.y * (v - .42);
  bend *= 1. - .18 * reach;
  vec3 p = vec3(x - .5 + side * reach * (cos(bend) - 1.), v - .5,
                reach * sin(bend) + .032 * motion.x * sin(reach * 6.));
  float roll = motion.z;
  p.xz = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xz;
  float pitch = motion.w;
  p.yz = mat2(cos(pitch), -sin(pitch), sin(pitch), cos(pitch)) * p.yz;
  height = max(0., p.z);
  light = 1. - .24 * (1. - cos(bend)) + .15 * side * sin(bend + roll);
  vec2 offset = p.xy * origin.zw * pose.z;
  offset = mat2(cos(pose.w), sin(pose.w), -sin(pose.w), cos(pose.w)) * offset;
  if (pass == 1) offset += vec2(.21, .29) * height * origin.z;
  else offset *= 1. / (1. - p.z * .29);
  vec2 point = (pose.xy + offset) / screen;
  gl_Position = vec4(point * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

const FRAGMENT = `
uniform highp int pass;
uniform sampler2D sprites, printed, backdrop;
uniform vec2 tile;
uniform float lift, colorMix;
in vec2 local, paper;
in float light, height;
out vec4 pixel;
void main() {
  if (pass == 0) {
    pixel = vec4(texture(backdrop, local).rgb, 1.);
    return;
  }
  vec2 coord = (tile + clamp(local, .012, .988)) / vec2(4., 3.);
  if (pass == 1) {
    float soft = 1.7 + 3.9 * height + 1.5 * lift;
    float coverage = textureLod(sprites, coord, soft).a;
    pixel = vec4(.19, .115, .052, coverage * .245 * colorMix * (1. - lift));
    return;
  }
  vec4 specimen = texture(sprites, coord);
  vec3 ink = texture(printed, paper).rgb;
  float outside = max(abs(paper.x - .5), abs(paper.y - .5));
  // Усики и тёмные края тоньше точки на странице: берём их из спрайта
  float detail = smoothstep(.14, .43, dot(ink - specimen.rgb, vec3(.299, .587, .114)));
  float reveal = max(detail, max(colorMix, smoothstep(.49, .5, outside)));
  vec3 pigment = mix(ink, specimen.rgb, reveal * .88);
  pixel = vec4(pigment * light, specimen.a);
}`

export function createWingLayer(film: Film, sprites: HTMLImageElement, all: number): WingLayer {
  const { gl, view } = film
  const { program, at } = createGpu(gl).program(VERTEX, FRAGMENT)
  const vao = gl.createVertexArray()
  const textures = Object.values(UNIT).map(prepareTexture)
  let width = 1
  let height = 1
  let page = { width: 1, height: 1 }
  let crops: [number, number, number, number][] = []

  function prepareTexture(unit: number): WebGLTexture {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit === UNIT.sprites ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (unit === UNIT.sprites) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprites)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    return texture
  }

  gl.useProgram(program)
  gl.uniform1i(at('sprites'), UNIT.sprites)
  gl.uniform1i(at('printed'), UNIT.printed)
  gl.activeTexture(gl.TEXTURE0 + SCENE_UNIT)

  // Копия снимается сразу после отрисовки: холст не хранит кадр между задачами
  function capture(unit: number, mask: number) {
    film.drawPage(mask)
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, view.width, view.height, 0)
    gl.activeTexture(gl.TEXTURE0 + SCENE_UNIT)
  }

  function resize(newWidth: number, newHeight: number, figures: Figure[]) {
    width = newWidth
    height = newHeight
    capture(UNIT.bare, all)
    capture(UNIT.printed, 0)
    page = { width: view.width, height: view.height }
    const [sx, sy] = [page.width / width, page.height / height]
    crops = figures.map((it) => [
      Math.floor((it.x - it.width / 2) * sx),
      Math.floor((height - it.y - it.inkHeight / 2) * sy),
      Math.ceil(it.width * sx) + 1,
      Math.ceil(it.inkHeight * sy) + 1,
    ])
  }

  function drawPage(mask: number) {
    gl.uniform1i(at('pass'), PASS.page)
    gl.uniform1i(at('backdrop'), mask === all ? UNIT.bare : UNIT.printed)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!mask || mask === all) return
    // Чистая бумага открывается только под взлетевшими
    gl.uniform1i(at('backdrop'), UNIT.bare)
    gl.enable(gl.SCISSOR_TEST)
    crops.forEach((crop, index) => {
      if (!(mask & (1 << index))) return
      gl.scissor(...crop)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    })
    gl.disable(gl.SCISSOR_TEST)
  }

  function drawWings(pass: number, { figure, x, y, angle, scale, fold, flex, roll, pitch, lift, color }: WingPose) {
    const isShadow = pass === PASS.shadow
    if (isShadow && (lift >= 1 || color < 0.01)) return
    gl.uniform4f(at('origin'), figure.x, figure.y, figure.width, figure.height)
    gl.uniform4f(at('pose'), x + (isShadow ? lift * figure.width * 0.14 : 0), y + (isShadow ? lift * figure.height * 0.21 : 0), scale, angle)
    gl.uniform4f(at('motion'), fold, flex, roll, pitch)
    gl.uniform2f(at('tile'), figure.index % SPRITE_COLUMNS, Math.floor(figure.index / SPRITE_COLUMNS))
    gl.uniform3f(at('joint'), figure.axis, figure.hinge, figure.head)
    gl.uniform1f(at('lift'), lift)
    gl.uniform1f(at('colorMix'), color)
    gl.drawArrays(gl.TRIANGLES, 0, WING_VERTICES)
  }

  // Снимки сделаны до полёта, а он рисует на холсте другого размера
  function fitView() {
    if (view.width !== page.width) view.width = page.width
    if (view.height !== page.height) view.height = page.height
    gl.viewport(0, 0, page.width, page.height)
  }

  function draw(mask: number, poses: WingPose[]) {
    fitView()
    gl.bindVertexArray(vao)
    gl.useProgram(program)
    gl.disable(gl.DEPTH_TEST)
    drawPage(mask)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform2f(at('screen'), width, height)
    for (const pass of [PASS.shadow, PASS.wings]) {
      gl.uniform1i(at('pass'), pass)
      poses.forEach((pose) => drawWings(pass, pose))
    }
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
  }

  function dispose() {
    textures.forEach((texture) => gl.deleteTexture(texture))
    gl.deleteProgram(program)
    gl.deleteVertexArray(vao)
  }

  return { resize, draw, dispose }
}
