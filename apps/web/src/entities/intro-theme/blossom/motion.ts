// Движение предметов, лепестка и камеры на террасе в любой момент показа и при любых пропорциях экрана
import type { Vector } from '../stage/mesh'

// Точка на столе и поворот вокруг вертикали
export type Placement = [number, number, number, number]
type MovingName = 'base' | 'book' | 'journal' | 'glasses'
export type ItemName = MovingName | 'terrace' | 'parapet' | 'desk' | 'vase' | 'branches' | 'petal' | 'lid' | 'mug' | 'pen'
export type Pose = {
  time: number
  items: Record<ItemName, Placement>
  // Предметы, которые ещё за краем стола
  hidden: ReadonlySet<ItemName>
  // Предметы, которые сейчас выезжают из-за края: видна только часть внутри rim
  entering: ReadonlySet<ItemName>
  // Сила тени под предметом, 0…1: проступает плавно, иначе край стола темнеет рывком
  contactShade: ReadonlyMap<ItemName, number>
  lid: number
  penRoll: number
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

const { sin, cos, PI, max, min, log } = Math
const RADIAN = PI / 180

const duration = 13.4
// Дальше камера и экран неподвижны: на холсте уже последний кадр
const stillFrom = 12.74
// Касания стола и другие события, секунды: по ним же собрана дорожка intro.mp3
const contacts = {
  petal: 3.72,
  laptop: [3.3, 5.2],
  lid: [5.05, 6.1],
  book: [4.4, 5.79],
  mug: [5.3, 6.6],
  journal: [5.5, 7.1],
  pen: [6.7, 7.35],
  glasses: [6.2, 7.79],
  screenOff: [10.12, 10.42],
  screenGlow: [10.62, 10.8],
  picture: [10.8, 11.55],
} as const
// Предметы стоят, тень больше не меняется
const settled = 7.83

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
// Край столешницы
const rim = 44.5
const bookThickness = 1.96
const journalThickness = 1.32
const penRadius = 0.535

type Range = readonly [from: number, to: number]
type Path = {
  at: readonly [x: number, z: number, yaw: number]
  // Откуда предмет выезжает: в начале пути он целиком за краем стола. Срез по краю камере не виден, если край дальний или боковой
  from: readonly [number, number]
  turn: number
  time: Range
}
const paths: Record<MovingName, Path> = {
  base: { at: [0, 0, 0], from: [-2.3, -57], turn: -0.065, time: contacts.laptop },
  book: { at: [25.8, 2.1, -0.12], from: [30.5, -4], turn: 0.14, time: contacts.book },
  journal: { at: [-17.15, 22.53, -0.49], from: [49.6, 23.7], turn: 0.11, time: contacts.journal },
  glasses: { at: [0.65, 25.76, -1.72], from: [26.4, 19.8], turn: -0.18, time: contacts.glasses },
}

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

function placeOnPath({ at: [x, z, yaw], from, turn, time: [start, stop] }: Path, t: number): Placement {
  const left = 1 - ease(t, start, stop)
  return [x + left * from[0], 0, z + left * from[1], yaw + turn * (1 - ease(t, start + 0.11, stop))]
}

// Чашка поднимается из-за дальнего края стола, проходит над ним и встаёт на книгу
function placeMug(t: number): Placement {
  const [start, stop] = contacts.mug
  const u = clamp((t - start) / (stop - start))
  const [x, z] = paths.book.at
  const left = 1 - ease(u, 0.2, 0.95)
  const height = mix(-19, bookThickness + 2.2, ease(u, 0, 0.42))
  return [x + 29 * left, mix(height, bookThickness, ease(u, 0.5, 1)), z - 4 * left, -0.66 + 0.14 * left]
}

// Ручка докатывается по блокноту и чуть отыгрывает назад; зажим приподнимает её, когда проходит снизу
function placePen(t: number, [x, , z, yaw]: Placement): { pen: Placement; penRoll: number } {
  const [start, stop] = contacts.pen
  const penYaw = yaw - 0.22
  const roll = 2.42 * (1 - ease(t, start, stop)) - 0.13 * sin(PI * clamp((t - stop) / 0.32))
  const penRoll = -roll / penRadius
  const clip = max(0, -0.62 * cos(penRoll) - 0.19 * sin(penRoll) - 0.46)
  return { pen: [x + roll * sin(penYaw), journalThickness + clip, z + roll * cos(penYaw), penYaw], penRoll }
}

function placeItems(t: number, petal: Placement) {
  const base = placeOnPath(paths.base, t)
  const journal = placeOnPath(paths.journal, t)
  const { pen, penRoll } = placePen(t, journal)
  const items: Record<ItemName, Placement> = {
    terrace: [39.2, 0, -29.4, -10 * RADIAN],
    parapet: [39.2, 0, -29.4, -10 * RADIAN],
    desk: [0, 0, 0, 0],
    vase: [15, 0, 22, 0],
    branches: [0, 0, 0, 0],
    petal,
    base,
    lid: base,
    book: placeOnPath(paths.book, t),
    journal,
    pen,
    glasses: placeOnPath(paths.glasses, t),
    mug: placeMug(t),
  }
  return { items, penRoll }
}

// Въезжают по столу
const entrances: [Range, ItemName[]][] = [
  [contacts.laptop, ['base', 'lid']],
  [contacts.book, ['book']],
  [contacts.journal, ['journal', 'pen']],
  [contacts.glasses, ['glasses']],
]
const appearances: [Range, ItemName[]][] = [...entrances, [contacts.mug, ['mug']]]
const CONTACT_FADE_S = 0.45
const pickItems = (list: [Range, ItemName[]][], isChosen: (time: Range) => boolean) => new Set(list.flatMap(([time, names]) => (isChosen(time) ? names : [])))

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

  return {
    ...placeItems(t, petal.place),
    time: t,
    hidden: pickItems(appearances, ([start]) => t < start),
    entering: pickItems(entrances, ([start, stop]) => t >= start && t < stop),
    contactShade: new Map(appearances.flatMap(([[start], names]) => names.map((name) => [name, ease(t, start, start + CONTACT_FADE_S)] as const))),
    lid: openLid(t),
    petalPitch: petal.pitch,
    petalTilt: petal.tilt,
    eye: [target[0] - distance * forward[0], target[1] - distance * forward[1], target[2] - distance * forward[2]],
    right: [cos(yaw), 0, -sin(yaw)],
    up: [-sin(yaw) * sin(pitch), cos(pitch), -cos(yaw) * sin(pitch)],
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
  rim,
  display,
  hinge,
  axle,
  glass,
  lidHeight,
  blossom,
  flowerYaw,
  phoneAspect,
  phoneHeight,
  safe,
  finalHeight,
  frame,
  ease,
}
