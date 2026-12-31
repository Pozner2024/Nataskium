// Движение предметов, лепестка и камеры на террасе в любой момент показа и при любых пропорциях экрана
import type { Vector } from '../stage/mesh'

// Точка на столе и поворот вокруг вертикали
export type Placement = [number, number, number, number]
type FallingName = 'base' | 'book' | 'mug' | 'journal' | 'pen' | 'glasses'
export type ItemName = FallingName | 'terrace' | 'parapet' | 'desk' | 'vase' | 'branches' | 'petal' | 'lid'
export type Pose = {
  time: number
  items: Record<ItemName, Placement>
  // Предметы, которые ещё не начали падать
  hidden: ReadonlySet<ItemName>
  // Наклон вбок при падении
  tilts: Partial<Record<ItemName, number>>
  lid: number
  petalPitch: number
  petalTilt: number
  eye: Vector
  right: Vector
  up: Vector
  forward: Vector
  focusDistance: number
  // Тангенс половины вертикального угла обзора
  lens: number
  aspect: number
  // Экран ноутбука: отражение гаснет, загорается подсветка, от центра расходится картинка
  dark: number
  glow: number
  power: number
}

const { sin, cos, abs, PI, max, min, log } = Math
const RADIAN = PI / 180

const duration = 13.4
// Дальше камера и экран неподвижны: на холсте уже последний кадр
const stillFrom = 12.74
// Касания стола и другие события, секунды: по ним же собрана дорожка intro.mp3
const contacts = {
  petal: 3.72,
  laptop: [3.6, 4.6],
  lid: [4.95, 6],
  book: [4.45, 5.4],
  mug: [5.1, 6.05],
  journal: [5.6, 6.5],
  pen: [6.15, 6.95],
  glasses: [6.55, 7.4],
  screenOff: [10.12, 10.42],
  screenGlow: [10.62, 10.8],
  picture: [10.8, 11.55],
} as const
// Предметы стоят, тень больше не меняется
const settled = 7.66

const display = [32.14, 19.69] as const
const hinge = -10.3
const axle = 1.71
const glass = -0.205
const lidHeight = 21.3
const openAngle = 102 * RADIAN
const screenY = axle + lidHeight * 0.51 * sin(openAngle) + glass * cos(openAngle)
const screenZ = hinge + lidHeight * 0.51 * cos(openAngle) - glass * sin(openAngle)
// Цветок крупным планом: от него отрывается лепесток
const blossom: Vector = [-4, 62, -6]
const flowerYaw = -43 * RADIAN
const bookThickness = 1.96
const journalThickness = 1.32

type Range = readonly [from: number, to: number]
type Fall = {
  at: readonly [x: number, y: number, z: number, yaw: number]
  // Поворот и наклон в начале падения
  turn: number
  tilt: number
  // Сдвиг в начале: предмет обходит ветку и букет, а не проходит сквозь цветы
  from?: readonly [x: number, z: number]
  halfWidth: number
  time: Range
}
const falls: Record<FallingName, Fall> = {
  base: { at: [0, 0, 0, 0], turn: -0.3, tilt: 0.16, from: [18, -29], halfWidth: 16.8, time: contacts.laptop },
  book: { at: [25.8, 0, 2.1, -0.12], turn: 0.5, tilt: -0.24, from: [5, -3], halfWidth: 7.4, time: contacts.book },
  mug: { at: [25.8, bookThickness, 2.1, -0.66], turn: -0.5, tilt: 0.1, halfWidth: 3, time: contacts.mug },
  journal: { at: [-17.15, 0, 22.53, -0.49], turn: -0.5, tilt: 0.26, halfWidth: 8.7, time: contacts.journal },
  pen: { at: [-17.15, journalThickness, 22.53, -0.71], turn: 0.9, tilt: -0.4, halfWidth: 6.6, time: contacts.pen },
  glasses: { at: [0.65, 0, 25.76, -1.72], turn: 0.6, tilt: 0.3, from: [-13, 7], halfWidth: 3, time: contacts.glasses },
}
// Подскок после касания
const REBOUND_S = 0.24
const REBOUND_HEIGHT = 0.5
// Запас над верхним краем кадра
const ABOVE_FRAME = 9

const phoneAspect = 9 / 16
const laptopAspect = 16 / 9
const phoneLens = 0.515
const finalDistance = 15.3
// Какую часть дисплея можно показать, чтобы рамка не попала в кадр
const safe = 0.98
const phoneHeight = 2 * finalDistance * phoneLens

const clamp = (x: number) => max(0, min(1, x))
const mix = (a: number, b: number, u: number) => a + (b - a) * u

function ease(t: number, from: number, to: number): number {
  const u = clamp((t - from) / (to - from))
  return u * u * (3 - 2 * u)
}

// 0 — вертикальный экран телефона, 1 — ноутбук 16:9 и шире. Между ними плавный переход
const wideness = (aspect: number) => ease(log(aspect), log(phoneAspect), log(laptopAspect))
// Экран выше 9:16 видит больше сверху и снизу, а по бокам столько же
const tallness = (aspect: number) => max(1, phoneAspect / aspect)
// Высота части дисплея в последнем кадре. Та же формула в стилях фона задания (BlossomScene.vue)
const finalHeight = (aspect: number) => min(phoneHeight, display[1] * safe, (display[0] * safe) / aspect)

// Высота верхнего края кадра над точкой стола
type Ceiling = (x: number, z: number) => number

function dropItem({ at: [x, y, z, yaw], turn, tilt, from = [0, 0], halfWidth, time: [start, touch] }: Fall, t: number, ceiling: Ceiling) {
  const u = clamp((t - start) / (touch - start))
  // Разгоняется, а у самого стола чуть притормаживает: касание мягкое
  const fallen = u * u * (2.5 - 1.5 * u)
  const lean = tilt * (1 - ease(u, 0.35, 1)) + 0.03 * Math.sign(tilt) * sin(PI * clamp((t - touch) / REBOUND_S))
  const rebound = REBOUND_HEIGHT * sin(PI * clamp((t - touch) / REBOUND_S))
  const height = (ceiling(x + from[0], z + from[1]) + ABOVE_FRAME) * (1 - fallen) + rebound + halfWidth * sin(abs(lean))
  const aside = 1 - ease(fallen, 0.1, 1)
  const place: Placement = [x + aside * from[0], y + height, z + aside * from[1], yaw + turn * (1 - ease(u, 0, 1))]
  return { place, lean }
}

function placeItems(t: number, petal: Placement, ceiling: Ceiling) {
  const drop = (name: FallingName) => dropItem(falls[name], t, ceiling)
  const [base, book, mug, journal, pen, glasses] = [drop('base'), drop('book'), drop('mug'), drop('journal'), drop('pen'), drop('glasses')]
  const items: Record<ItemName, Placement> = {
    terrace: [39.2, 0, -29.4, -10 * RADIAN],
    parapet: [39.2, 0, -29.4, -10 * RADIAN],
    desk: [0, 0, 0, 0],
    vase: [15, 0, 22, 0],
    branches: [0, 0, 0, 0],
    petal,
    base: base.place,
    lid: base.place,
    book: book.place,
    journal: journal.place,
    pen: pen.place,
    glasses: glasses.place,
    mug: mug.place,
  }
  const tilts = { base: base.lean, lid: base.lean, book: book.lean, journal: journal.lean, pen: pen.lean, glasses: glasses.lean, mug: mug.lean }
  return { items, tilts }
}

const findHidden = (t: number) => {
  const waiting = (Object.keys(falls) as FallingName[]).filter((name) => t < falls[name].time[0])
  return new Set<ItemName>(waiting.includes('base') ? [...waiting, 'lid'] : waiting)
}

// Крышка чуть отыгрывает назад в конце
function openLid(t: number): number {
  const [start, stop] = contacts.lid
  return openAngle * ease(t, start, stop) + 0.029 * sin(PI * ease(t, stop - 0.4, stop + 0.18))
}

function dropPetal(t: number) {
  const u = clamp((t - 1.38) / 2.34)
  const drop = u * u * (1.84 - 0.84 * u)
  // Сначала лепесток выскальзывает вниз из-за соседних и только потом качается: иначе он прошёл бы сквозь них
  const free = ease(u, 0.13, 0.32)
  const tucked = 0.4 * ease(u, 0, 0.09) * (1 - free)
  const sway = sin(PI * u) * free
  const land = ease(t, 3.46, 3.75)
  const bounce = 0.43 * sin(PI * clamp((t - contacts.petal) / 0.22))
  const place: Placement = [
    mix(blossom[0], -26.4, drop) + sway * (6 * sin(10 * u) - 5) - tucked * sin(flowerYaw),
    mix(blossom[1], 0.048, drop) + sway * 0.88 * sin(17 * u) + bounce,
    mix(blossom[2], -4.27, drop) + sway * (6.7 + 4.5 * sin(8 * u)) - tucked * cos(flowerYaw),
    flowerYaw + 7.6 * ease(u, 0.12, 1),
  ]
  return {
    place,
    pitch: mix((0.58 * sin(u * 18) + 0.4 * u) * free, PI / 2, land) + 0.22 * bounce,
    tilt: (1 - land) * free * (0.93 * sin(12 * u) - 0.36 * sin(19 * u)),
  }
}

function frame(t: number, aspect: number): Pose {
  const petal = dropPetal(t)
  const wide = wideness(aspect)
  // На широком экране объектив длиннее: предметы крупнее
  const lens = phoneLens * (1 - 0.24 * wide) * tallness(aspect)
  const glide = ease(t, -0.45, 1.48)
  const widen = ease(t, 1.44, 3.97)
  const follow = ease(t, 1.48, 2.48) * (1 - ease(t, 2.55, 3.9))
  const onPetal = ease(t, 1.39, 1.84) * (1 - ease(t, 3.06, 3.97))
  const drift = ease(t, 3.72, 8.44)
  const settle = ease(t, 6.64, 8.54)
  const orbit = ease(t, 8.36, 11.36)
  const entry = ease(t, 10.02, stillFrom)
  const yaw = mix(-33 - 12 * glide, -56 + 5.4 * drift, widen) * (1 - orbit) * RADIAN
  const elevation = mix(-3 + 6 * glide, 19.4 + 1.7 * drift - 5.3 * settle, widen)
  const pitch = (mix(elevation, 12, orbit) + 5 * sin(PI * orbit)) * RADIAN
  // На широком экране середина кадра ближе к столу: блокнот и очки видны целиком
  const lowered = wide * 9.5 * drift * (1 - ease(t, 9.2, 11.2))
  const target: Vector = [
    mix(5.65 - 9.65 * glide, 0, widen) + 0.45 * follow * (petal.place[0] - blossom[0]),
    mix(mix(69.25 - 8.05 * glide, 18.6 - 0.7 * drift + 6.8 * settle, widen), screenY, orbit) - lowered,
    mix(mix(-2 - 4 * glide, 2.2, widen), screenZ, orbit),
  ]
  const terraceDistance = 94 + 7 * wide - 4 * drift + 25 * settle * (1 - 0.72 * wide) - 26 * orbit * (1 - 0.4 * wide)
  const lastDistance = finalHeight(aspect) / (2 * lens)
  const distance = mix(mix(25.5 - 4.4 * glide, terraceDistance, widen), lastDistance, entry)
  const forward: Vector = [-sin(yaw) * cos(pitch), -sin(pitch), -cos(yaw) * cos(pitch)]
  const toPetal = forward.reduce((sum, axis, i) => sum + (petal.place[i]! - target[i]!) * axis, 0)

  const eye: Vector = [target[0] - distance * forward[0], target[1] - distance * forward[1], target[2] - distance * forward[2]]
  const up: Vector = [-sin(yaw) * sin(pitch), cos(pitch), -cos(yaw) * sin(pitch)]
  // Луч верхнего края кадра: up · d = lens · (forward · d)
  const edge = up.map((axis, i) => axis - lens * forward[i]!) as Vector
  const ceiling: Ceiling = (x, z) => max(0, eye[1] - (edge[0] * (x - eye[0]) + edge[2] * (z - eye[2])) / edge[1])

  return {
    ...placeItems(t, petal.place, ceiling),
    time: t,
    hidden: findHidden(t),
    lid: openLid(t),
    petalPitch: petal.pitch,
    petalTilt: petal.tilt,
    eye,
    right: [cos(yaw), 0, -sin(yaw)],
    up,
    forward,
    focusDistance: distance + onPetal * toPetal,
    lens,
    aspect,
    dark: ease(t, ...contacts.screenOff),
    glow: ease(t, ...contacts.screenGlow),
    power: clamp((t - contacts.picture[0]) / (contacts.picture[1] - contacts.picture[0])),
  }
}

export const motion = {
  duration,
  stillFrom,
  contacts,
  settled,
  display,
  hinge,
  axle,
  glass,
  lidHeight,
  screen: [0, screenY, screenZ] as Vector,
  blossom,
  flowerYaw,
  phoneAspect,
  phoneHeight,
  safe,
  finalHeight,
  frame,
  ease,
}
