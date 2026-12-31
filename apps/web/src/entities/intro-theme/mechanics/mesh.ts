import type { Vec3 } from './camera'
import {
  BUTTON, CRADLE, LAMP, LEVER, MAGNET, PEGS, PIN, POST_X, RAMP, ROLLER_RADIUS, STOPPER, cradleX,
} from './motion'

// Номера материалов совпадают с шейдером
export const MATERIAL = { roller: 0, ball: 1, satin: 2, black: 3, pale: 4, wire: 5, strip: 6, core: 7, rubber: 8, slab: 9, globe: 10, copper: 11 } as const

// Положение, нормаль, материал
export const VERTEX_SIZE = 7
const ROUND = 28
const CRADLE_X = 2
const CRADLE_Z = 0.62

type Pair = [number, number]

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function unit(a: Vec3): Vec3 {
  const length = Math.hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

function createMesh() {
  const data: number[] = []

  function vertex(point: Vec3, normal: Vec3, material: number) {
    data.push(...point, ...normal, material)
  }

  function quad(corners: [Vec3, Vec3, Vec3, Vec3], normals: [Vec3, Vec3, Vec3, Vec3], material: number) {
    for (const index of [0, 1, 2, 0, 2, 3] as const) vertex(corners[index], normals[index], material)
  }

  // Тело вращения вокруг отрезка from → to. Профиль — пары «радиус, расстояние вдоль оси», каждая грань со своей нормалью
  function lathe(from: Vec3, to: Vec3, profile: Pair[], material: number, segments = ROUND) {
    const axis = unit(sub(to, from))
    const side = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const front = cross(axis, side)
    const spoke = (turn: number): Vec3 => {
      const angle = (2 * Math.PI * turn) / segments
      return [0, 1, 2].map((i) => side[i]! * Math.cos(angle) + front[i]! * Math.sin(angle)) as Vec3
    }
    for (let part = 1; part < profile.length; part++) {
      const [radiusA, heightA] = profile[part - 1]!
      const [radiusB, heightB] = profile[part]!
      const slant = Math.hypot(radiusB - radiusA, heightB - heightA) || 1
      const outward = (heightB - heightA) / slant
      const along = (radiusA - radiusB) / slant
      for (let turn = 0; turn < segments; turn++) {
        const a = spoke(turn)
        const b = spoke(turn + 1)
        const place = (ray: Vec3, radius: number, height: number) => [0, 1, 2].map((i) => from[i]! + axis[i]! * height + ray[i]! * radius) as Vec3
        const lean = (ray: Vec3) => [0, 1, 2].map((i) => ray[i]! * outward + axis[i]! * along) as Vec3
        quad([place(a, radiusA, heightA), place(b, radiusA, heightA), place(b, radiusB, heightB), place(a, radiusB, heightB)], [lean(a), lean(b), lean(b), lean(a)], material)
      }
    }
  }

  // Стержень с фаской на торцах: фаска ловит блик
  function rod(from: Vec3, to: Vec3, radius: number, material: number, segments = ROUND, bevel = Math.min(radius * 0.3, 0.012)) {
    const length = Math.hypot(...sub(to, from))
    lathe(from, to, [[0, 0], [radius - bevel, 0], [radius, bevel], [radius, length - bevel], [radius - bevel, length], [0, length]], material, segments)
  }

  // Непрерывная тонкая проволока с общей нормалью на стыках сегментов.
  function tube(points: Vec3[], radius: number, material: number, segments = 8) {
    const rings = points.map((point, index) => {
      const axis = unit(sub(points[Math.min(index + 1, points.length - 1)]!, points[Math.max(0, index - 1)]!))
      const side = unit(cross(axis, [0, 0, 1]))
      const front = cross(axis, side)
      return Array.from({ length: segments }, (_, turn) => {
        const angle = (2 * Math.PI * turn) / segments
        const normal = side.map((component, i) => component * Math.cos(angle) + front[i]! * Math.sin(angle)) as Vec3
        return { point: point.map((component, i) => component + radius * normal[i]!) as Vec3, normal }
      })
    })
    for (let index = 1; index < rings.length; index++) {
      for (let turn = 0; turn < segments; turn++) {
        const next = (turn + 1) % segments
        const vertices = [rings[index - 1]![turn]!, rings[index - 1]![next]!, rings[index]![next]!, rings[index]![turn]!] as const
        quad(vertices.map((v) => v.point) as [Vec3, Vec3, Vec3, Vec3], vertices.map((v) => v.normal) as [Vec3, Vec3, Vec3, Vec3], material)
      }
    }
  }

  function sphere([x, y, z]: Vec3, radius: number, material: number, rings = 20, segments = 32) {
    const point = (ring: number, turn: number): Vec3 => {
      const polar = (Math.PI * ring) / rings
      const angle = (2 * Math.PI * turn) / segments
      return [Math.sin(polar) * Math.cos(angle), Math.cos(polar), Math.sin(polar) * Math.sin(angle)]
    }
    const place = (normal: Vec3): Vec3 => [x + normal[0] * radius, y + normal[1] * radius, z + normal[2] * radius]
    for (let ring = 0; ring < rings; ring++) {
      for (let turn = 0; turn < segments; turn++) {
        const normals: [Vec3, Vec3, Vec3, Vec3] = [point(ring, turn), point(ring, turn + 1), point(ring + 1, turn + 1), point(ring + 1, turn)]
        quad(normals.map(place) as typeof normals, normals, material)
      }
    }
  }

  // Брусок со скошенными рёбрами
  function box(center: Vec3, half: Vec3, material: number, bevel = 0.012) {
    const faces: Pair[] = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]
    const corner = (axis: number, sign: number, u: number, v: number): Vec3 => {
      const point: Vec3 = [...center]
      const uAxis = (axis + 1) % 3
      const vAxis = (axis + 2) % 3
      point[axis] = center[axis]! + sign * half[axis]!
      point[uAxis] = center[uAxis]! + u * (half[uAxis]! - bevel)
      point[vAxis] = center[vAxis]! + v * (half[vAxis]! - bevel)
      return point
    }
    for (const [axis, sign] of faces) {
      const normal: Vec3 = [0, 0, 0]
      normal[axis] = sign
      quad([corner(axis, sign, -1, -1), corner(axis, sign, 1, -1), corner(axis, sign, 1, 1), corner(axis, sign, -1, 1)], [normal, normal, normal, normal], material)
      const next = (axis + 1) % 3
      for (const other of [1, -1]) {
        const slope: Vec3 = [0, 0, 0]
        slope[axis] = sign
        slope[next] = other
        const edge = unit(slope)
        quad([corner(axis, sign, other, -1), corner(axis, sign, other, 1), corner(next, other, 1, sign), corner(next, other, -1, sign)], [edge, edge, edge, edge], material)
      }
    }
  }

  return { data, quad, lathe, rod, tube, sphere, box }
}

type Mesh = ReturnType<typeof createMesh>

const slopeX = Math.cos(RAMP.angle)
const slopeY = -Math.sin(RAMP.angle)

// Точка у плоскости: расстояние вдоль неё, высота над поверхностью, смещение по z
function onRamp(along: number, above: number, z: number): Vec3 {
  return [RAMP.x + along * slopeX - above * slopeY, RAMP.y + along * slopeY + above * slopeX, z]
}

function addFrame(mesh: Mesh) {
  for (const x of [-CRADLE_X, CRADLE_X]) {
    // Поперечина под стеклом: рама маятника держит и наклонную плоскость
    const along = (x - RAMP.x) / slopeX
    const [, y] = onRamp(along, -RAMP.thickness - 0.026, 0)
    mesh.rod([x, y, -CRADLE_Z - 0.05], [x, y, CRADLE_Z + 0.05], 0.026, MATERIAL.satin, 18)
    for (const z of [-CRADLE_Z, CRADLE_Z]) {
      mesh.rod([x, 0, z], [x, y + 0.02, z], 0.035, MATERIAL.satin, 20)
      // Резиновая подошва, регулируемая опора и шестигранная контргайка.
      mesh.lathe([x, 0, z], [x, 1, z], [[0, 0], [0.11, 0], [0.13, 0.015], [0.13, 0.034], [0.10, 0.057], [0, 0.057]], MATERIAL.black, 20)
      mesh.rod([x, 0.054, z], [x, 0.115, z], 0.070, MATERIAL.satin, 6, 0.01)
      // Зажимы стержней с головками крепёжных винтов.
      mesh.rod([x, y - 0.065, z], [x, y + 0.025, z], 0.060, MATERIAL.black, 14)
      mesh.rod([x, CRADLE.pivotY - 0.047, z], [x, CRADLE.pivotY + 0.047, z], 0.058, MATERIAL.copper, 14)
      mesh.rod([x, CRADLE.pivotY, z - 0.067], [x, CRADLE.pivotY, z + 0.067], 0.031, MATERIAL.satin, 6, 0.007)
    }
  }
  for (const z of [-CRADLE_Z, CRADLE_Z]) {
    mesh.rod([-CRADLE_X, CRADLE.pivotY, z], [CRADLE_X, CRADLE.pivotY, z], 0.024, MATERIAL.copper, 18)
    for (let index = 0; index < CRADLE.count; index++) {
      const x = cradleX(index)
      mesh.rod([x - 0.022, CRADLE.pivotY, z], [x + 0.022, CRADLE.pivotY, z], 0.034, MATERIAL.copper, 18)
    }
  }
}

function addRampDetails(mesh: Mesh) {
  for (const z of [-PEGS.z, PEGS.z]) mesh.rod(onRamp(PEGS.distance, -0.02, z), onRamp(PEGS.distance, 0.4, z), PEGS.radius, MATERIAL.satin, 18)
  mesh.rod(onRamp(PIN.distance, -RAMP.thickness, 0), onRamp(PIN.distance, -RAMP.thickness - 0.28, 0), 0.065, MATERIAL.black, 24)
}

function addLeverMount(mesh: Mesh) {
  mesh.box([LEVER.x + 0.12, 0.025, 0], [0.42, 0.025, 0.2], MATERIAL.black)
  for (const dx of [-0.24, 0.4]) {
    for (const z of [-0.13, 0.13]) {
      mesh.rod([LEVER.x + dx, 0.047, z], [LEVER.x + dx, 0.066, z], 0.036, MATERIAL.satin, 6, 0.005)
    }
  }
  for (const z of [-0.085, 0.085]) {
    mesh.box([LEVER.x, 0.13, z], [0.06, 0.1, 0.022], MATERIAL.black)
    mesh.rod([LEVER.x, LEVER.y, z - 0.03], [LEVER.x, LEVER.y, z + 0.03], 0.052, MATERIAL.satin, 14)
  }
  mesh.rod([LEVER.x, LEVER.y, -0.235], [LEVER.x, LEVER.y, 0.135], 0.036, MATERIAL.copper, 24)
  // Витки возвратной пружины на оси
  for (const z of [-0.16, -0.185, -0.21]) mesh.rod([LEVER.x, LEVER.y, z - 0.008], [LEVER.x, LEVER.y, z + 0.008], 0.07, MATERIAL.copper, 24, 0.006)
  const post = LEVER.x + 0.42
  mesh.rod([post, 0.04, 0], [post, STOPPER.y + 0.07, 0], 0.03, MATERIAL.satin, 20)
  mesh.rod([post + 0.05, STOPPER.y, 0], [STOPPER.x, STOPPER.y, 0], 0.022, MATERIAL.satin, 18)
  mesh.sphere([STOPPER.x, STOPPER.y, 0], STOPPER.radius, MATERIAL.rubber, 12, 18)
}

const POST_RADIUS = 0.06
export const SWITCH_Y = BUTTON.y + ((POST_X - BUTTON.x) / BUTTON.direction.x) * BUTTON.direction.y
const housingLength = (POST_X - BUTTON.x) / BUTTON.direction.x

function alongButton(distance: number): Vec3 {
  return [BUTTON.x + BUTTON.direction.x * distance, BUTTON.y + BUTTON.direction.y * distance, 0]
}

export const LAMP_BASE_Y = LAMP.y - LAMP.radius - 0.02

function addLampPost(mesh: Mesh) {
  mesh.lathe([POST_X, 0, 0], [POST_X, 1, 0], [[0, 0], [0.43, 0], [0.48, 0.018], [0.48, 0.047], [0.43, 0.069], [0.14, 0.069], [0.09, 0.11], [0, 0.11]], MATERIAL.black, 36)
  mesh.rod([POST_X, 0.082, 0], [POST_X, 0.17, 0], 0.105, MATERIAL.satin, 6, 0.014)
  mesh.rod([POST_X, 0.04, 0], [POST_X, LAMP_BASE_Y, 0], POST_RADIUS, MATERIAL.black, 28)
  mesh.box([POST_X, (SWITCH_Y + LAMP_BASE_Y) / 2, POST_RADIUS], [0.02, (LAMP_BASE_Y - SWITCH_Y) / 2, 0.006], MATERIAL.strip, 0.003)
  mesh.rod(alongButton(0.2), alongButton(housingLength + 0.12), 0.15, MATERIAL.black, 36)
  mesh.rod(alongButton(0.17), alongButton(0.21), 0.12, MATERIAL.copper, 36)
  // Фасонный патрон с ребристыми металлическими ободками и изолятором.
  mesh.lathe([POST_X, LAMP_BASE_Y - 0.13, 0], [POST_X, LAMP_BASE_Y + 1, 0], [[0, 0], [0.095, 0], [0.12, 0.027], [0.16, 0.045], [0.16, 0.11], [0.18, 0.13], [0.18, 0.18], [0, 0.18]], MATERIAL.copper, 32)
  mesh.rod([POST_X, LAMP_BASE_Y - 0.044, 0], [POST_X, LAMP_BASE_Y - 0.019, 0], 0.164, MATERIAL.black, 24, 0.002)
  mesh.rod([POST_X, LAMP_BASE_Y + 0.005, 0], [POST_X, LAMP_BASE_Y + 0.034, 0], 0.183, MATERIAL.satin, 24, 0.004)
  mesh.rod([POST_X, LAMP.y - LAMP.radius + 0.02, 0], [POST_X, LAMP.y - 0.30, 0], 0.075, MATERIAL.black, 18)
  addFilament(mesh)
}

function addFilament(mesh: Mesh) {
  // Две токоведущие ножки и вольфрамовая спираль на месте источника света.
  const halfSpan = 0.15
  const coilRadius = 0.036
  const turns = 5
  const steps = turns * 12
  const endY = LAMP.y + coilRadius
  for (const sign of [-1, 1]) {
    const x = LAMP.x + sign * halfSpan
    mesh.rod([LAMP.x + sign * 0.046, LAMP.y - 0.32, 0], [x, LAMP.y - 0.14, 0], 0.012, MATERIAL.satin, 8, 0.002)
    mesh.rod([x, LAMP.y - 0.14, 0], [x, endY, 0], 0.012, MATERIAL.satin, 8, 0.002)
  }
  const winding: Vec3[] = Array.from({ length: steps + 1 }, (_, step) => {
    const t = step / steps
    const angle = t * Math.PI * turns * 2
    return [LAMP.x + (2 * t - 1) * halfSpan, LAMP.y + coilRadius * Math.cos(angle), coilRadius * Math.sin(angle)]
  })
  mesh.tube(winding, 0.0105, MATERIAL.core)
}

function staticParts(): number[] {
  const mesh = createMesh()
  addFrame(mesh)
  addRampDetails(mesh)
  addLeverMount(mesh)
  addLampPost(mesh)
  return mesh.data
}

// Начало координат рычага — его ось
function leverParts(): number[] {
  const mesh = createMesh()
  const height = LEVER.top - LEVER.y
  const magnet: Vec3 = [MAGNET.x - LEVER.x, MAGNET.y - LEVER.y, 0]
  const reach = -magnet[0] / MAGNET.direction.x
  const stem = (distance: number): Vec3 => [magnet[0] + MAGNET.direction.x * distance, magnet[1] + MAGNET.direction.y * distance, 0]
  const paddleY = LEVER.paddleHeight
  mesh.box([0, (height - 0.1) / 2, 0], [LEVER.halfWidth, (height + 0.1) / 2, 0.028], MATERIAL.pale)
  mesh.rod([-LEVER.paddle, paddleY, 0], [-LEVER.halfWidth + 0.01, paddleY, 0], 0.12, MATERIAL.copper, 32, 0.006)
  mesh.rod(stem(0), stem(0.1), 0.095, MATERIAL.black, 32)
  mesh.rod(stem(0.095), stem(reach), 0.036, MATERIAL.satin, 20)
  mesh.rod([0, 0, -0.055], [0, 0, 0.055], 0.075, MATERIAL.copper, 32)
  return mesh.data
}

// Начало координат подвеса — точка на оси качания, шар внизу
function bobParts(): number[] {
  const mesh = createMesh()
  const collar = -CRADLE.length + CRADLE.radius + 0.035
  mesh.sphere([0, -CRADLE.length, 0], CRADLE.radius, MATERIAL.ball, 20, 36)
  mesh.rod([0, collar - 0.05, 0], [0, collar, 0], 0.032, MATERIAL.copper, 18)
  for (const z of [-CRADLE_Z, CRADLE_Z]) mesh.rod([0, collar - 0.008, 0], [0, 0, z], 0.006, MATERIAL.wire, 6, 0.001)
  return mesh.data
}

function rollerParts(): number[] {
  const mesh = createMesh()
  mesh.sphere([0, 0, 0], ROLLER_RADIUS, MATERIAL.roller, 20, 36)
  return mesh.data
}

// Штифт стоит по нормали к плоскости, начало координат — верхний торец
function pinParts(): number[] {
  const mesh = createMesh()
  mesh.rod([0, -0.28, 0], [0, 0, 0], PIN.radius, MATERIAL.satin, 16, 0.006)
  return mesh.data
}

function buttonParts(): number[] {
  const mesh = createMesh()
  mesh.rod(alongButton(0), alongButton(0.04), 0.105, MATERIAL.copper, 36, 0.01)
  mesh.rod(alongButton(0.03), alongButton(0.3), 0.038, MATERIAL.satin, 20)
  return mesh.data
}

// Стекло с прорезью под рычаг: одна фигура, внутренних граней нет
function slabParts(): number[] {
  const mesh = createMesh()
  const { start, notch, end, halfWidth, notchHalfWidth, thickness } = RAMP
  const up: Vec3 = [-slopeY, slopeX, 0]
  const down: Vec3 = [slopeY, -slopeX, 0]
  const parts: [number, number, number, number][] = [
    [start, notch, -halfWidth, halfWidth],
    [notch, end, -halfWidth, -notchHalfWidth],
    [notch, end, notchHalfWidth, halfWidth],
  ]
  for (const [a, b, near, far] of parts) {
    for (const [above, normal] of [[0, up], [-thickness, down]] as const) {
      mesh.quad([onRamp(a, above, near), onRamp(b, above, near), onRamp(b, above, far), onRamp(a, above, far)], [normal, normal, normal, normal], MATERIAL.slab)
    }
  }
  const outline: Pair[] = [
    [start, -halfWidth], [end, -halfWidth], [end, -notchHalfWidth], [notch, -notchHalfWidth],
    [notch, notchHalfWidth], [end, notchHalfWidth], [end, halfWidth], [start, halfWidth],
  ]
  outline.forEach(([along, z], index) => {
    const [nextAlong, nextZ] = outline[(index + 1) % outline.length]!
    const length = Math.hypot(nextAlong - along, nextZ - z)
    const outX = (nextZ - z) / length
    const normal: Vec3 = [outX * slopeX, outX * slopeY, -(nextAlong - along) / length]
    mesh.quad([onRamp(along, 0, z), onRamp(nextAlong, 0, nextZ), onRamp(nextAlong, -thickness, nextZ), onRamp(along, -thickness, z)], [normal, normal, normal, normal], MATERIAL.slab)
  })
  return mesh.data
}

function globeParts(): number[] {
  const mesh = createMesh()
  // Нижний полюс сферы скрыт в патроне, поэтому отдельная горловина не нужна.
  mesh.sphere([LAMP.x, LAMP.y, 0], LAMP.radius, MATERIAL.globe, 28, 48)
  return mesh.data
}

export function buildParts() {
  return {
    fixed: staticParts(),
    lever: leverParts(),
    bob: bobParts(),
    roller: rollerParts(),
    pin: pinParts(),
    button: buttonParts(),
    slab: slabParts(),
    globe: globeParts(),
  }
}
export type MechanicsPart = keyof ReturnType<typeof buildParts>
