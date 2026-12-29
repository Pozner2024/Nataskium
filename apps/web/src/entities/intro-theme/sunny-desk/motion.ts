// Движение предметов и камеры: положение всего на столе в любой момент показа и при любых пропорциях экрана
export type Vector = [number, number, number]
// Точка на столе и поворот вокруг вертикали
export type Placement = [number, number, number, number]
export type ItemName = 'desk' | 'plant' | 'base' | 'lid' | 'mouse' | 'book0' | 'book1' | 'book2' | 'coaster' | 'mug'
export type Pose = {
  time: number
  items: Record<ItemName, Placement>
  // Наклон при касании: ноутбук и книги опускаются сначала одним краем
  tilt: Partial<Record<ItemName, number>>
  lid: number
  eye: Vector
  right: Vector
  up: Vector
  forward: Vector
  focusDistance: number
  // Тангенс половины вертикального угла обзора
  lens: number
  aspect: number
  // Предметы выше ещё не показываются
  hiddenAbove: number
  // Насколько включился экран ноутбука
  power: number
}
type Falling = Pick<Pose, 'items' | 'tilt'>

const { sin, cos, PI, max, min, tan, abs, log } = Math
const RADIAN = PI / 180

const duration = 11.6
// Дальше камера и экран неподвижны: на холсте уже последний кадр
const stillFrom = 10.69
// Касания стола и другие события, секунды: по ним же собрана дорожка intro.mp3
const contacts = {
  laptop: 0.91,
  lid: [0.97, 1.86],
  mouse: 2.34,
  mouseRest: 2.6,
  books: [2.99, 3.28, 3.57],
  coaster: 4.14,
  mug: 4.64,
  screen: [8.33, 9.03],
} as const

const display = [32.14, 19.69] as const
// Вершина горы в долях дисплея
const summit = [0.353, 0.444] as const
const hinge = -10.3
const axle = 1.71
const glass = -0.205
const lidHeight = 21.3
const openAngle = 102 * RADIAN
const screenY = axle + lidHeight * 0.51 * sin(openAngle) + glass * cos(openAngle)
const screenZ = hinge + lidHeight * 0.51 * cos(openAngle) - glass * sin(openAngle)
const mouse = [23.6, 5.9] as const
const books = [23.75, -25.5] as const
const cup = [-20.2, -17.35] as const
// Ширина, толщина, глубина и поворот, снизу вверх
const bookSizes = [
  [21.9, 3.05, 15.9, -0.08],
  [20.3, 2.48, 14.4, 0.052],
  [19.35, 2.82, 13.7, -0.047],
] as const

const phoneAspect = 9 / 16
const laptopAspect = 16 / 9
const finalDistance = 13.6
// Какую часть дисплея можно показать и сколько оставить до его края
const safe = 0.98
const margin = 0.01
const finalHeight = 2 * finalDistance * tan(30 * RADIAN)

const clamp = (x: number) => max(0, min(1, x))
const mix = (a: number, b: number, u: number) => a + (b - a) * u

function ease(t: number, from: number, to: number): number {
  const u = clamp((t - from) / (to - from))
  return u * u * (3 - 2 * u)
}

// Предмет замедляется у самого стола
function lower(t: number, start: number, end: number, clearance: number, impact: number): number {
  const u = clamp((t - start) / (end - start))
  return clearance * (1 - u) * (1 + u - (2 - impact) * u * u)
}

function stackBooks(t: number, { items, tilt }: Falling, rise: number) {
  let y = 0
  bookSizes.forEach(([width, thickness, , yaw], i) => {
    const contact = contacts.books[i]!
    const start = contact - 0.56
    const sign = i === 1 ? -1 : 1
    const angle = sign * (0.124 * (1 - ease(t, contact - 0.24, contact + 0.082)) - 0.011 * sin(PI * ease(t, contact + 0.08, contact + 0.2)))
    const lift = width * 0.5 * abs(sin(angle))
    const dx = sign * (1 - ease(t, start, contact + 0.15))
    const name = `book${i}` as ItemName
    items[name] = [books[0] + dx, y + lower(t, start, contact, 78 * rise, 0.63) + lift, books[1] - 0.46 * dx, yaw + 0.21 * dx]
    tilt[name] = angle
    y += thickness
  })
}

// 0 — вертикальный экран телефона, 1 — ноутбук 16:9 и шире. Между ними плавный переход
const wideness = (aspect: number) => ease(log(aspect), log(phoneAspect), log(laptopAspect))
// Экран выше 9:16 видит больше сверху и снизу
const tallness = (aspect: number) => max(1, phoneAspect / aspect)

// Часть дисплея в последнем кадре: рамка не видна при любых пропорциях, в центре вершина горы, насколько пускают края.
// Та же формула в стилях фона задания (SunnyDeskScene.vue)
function finalView(aspect: number): { height: number; center: [number, number] } {
  const height = min(finalHeight * tallness(aspect), display[1] * safe, (display[0] * safe) / aspect)
  const centre = (i: 0 | 1, half: number) => min(1 - half - margin, max(half + margin, summit[i]))
  return { height, center: [centre(0, (height * aspect) / display[0] / 2), centre(1, height / display[1] / 2)] }
}

function placeItems(t: number, aspect: number) {
  const { laptop, mouse: mouseContact, mouseRest, coaster, mug } = contacts
  // На экране выше 9:16 предметы опускаются с большей высоты, иначе возникали бы прямо в кадре
  const rise = 1 + 1.2 * (tallness(aspect) - 1)
  const held = 1 - ease(t, 0.23, 1.04)
  const lean = -0.072 * (1 - ease(t, 0.61, 0.985))
  const slide = 1 - ease(t, 1.87, mouseRest)
  const base: Placement = [3.8 * held, lower(t, 0.15, laptop, 79 * rise, 0.16) + 16.8 * abs(sin(lean)), 1.4 * held, -0.12 * held]
  const nowhere: Placement = [0, 0, 0, 0]
  const falling: Falling = {
    tilt: { base: lean, lid: lean },
    items: {
      desk: nowhere,
      plant: [-65, -3.8, 58, 144 * RADIAN],
      base,
      lid: base,
      mouse: [mouse[0] + 2.68 * slide, lower(t, 1.76, mouseContact, 76 * rise, 0.33), mouse[1] + 6 * slide, -0.105 + 0.32 * slide],
      book0: nowhere,
      book1: nowhere,
      book2: nowhere,
      coaster: [cup[0], lower(t, 3.54, coaster, 74 * rise, 0.44), cup[1], 0],
      mug: [cup[0], lower(t, 3.83, mug, 76 * rise, 0.058), cup[1], -0.49 + 0.27 * (1 - ease(t, 3.94, mug))],
    },
  }
  stackBooks(t, falling, rise)
  return { ...falling, hiddenAbove: 74 * rise }
}

function frame(t: number, aspect: number): Pose {
  const wide = wideness(aspect)
  // На широком экране объектив длиннее: предметы крупнее, а ближние книги не искажаются
  const zoom = 1 - 0.4 * wide
  const last = finalView(aspect)
  const lastDistance = (finalDistance * (last.height / (finalHeight * tallness(aspect)))) / zoom
  const orbit = ease(t, 4.91, 8.62)
  const approach = ease(t, 8.28, stillFrom)
  const aim = ease(t, 5.25, 8.9)
  const yaw = (148 - 4 * ease(t, 0, 5)) * (1 - orbit) * RADIAN
  const elevation = (16 + 3 * ease(t, 0, 5) + 10 * sin(PI * orbit) - 7 * aim) * RADIAN
  const nearness = 1 - 0.12 * wide + 0.08 * wide * sin(PI * orbit)
  const distance = mix((114 - 7 * ease(t, 0, 5) - 16 * orbit) * nearness, lastDistance, approach)

  // Точка, на которую смотрит камера: предметы, затем дисплей, в конце вершина горы
  const reframe = ease(t, 8.85, 10.63)
  const raise = (0.5 - last.center[1]) * display[1] * reframe
  const target: Vector = [
    mix(2.4, 0, aim) + 4.2 * sin(PI * aim) + wide * 1.5 * (1 - aim) + (last.center[0] - 0.5) * display[0] * reframe,
    mix(12.6, screenY, aim) - wide * 8 * (1 - approach) + raise * sin(openAngle),
    mix(-4.2, screenZ, aim) + raise * cos(openAngle),
  ]
  const forward: Vector = [-sin(yaw) * cos(elevation), -sin(elevation), -cos(yaw) * cos(elevation)]
  const onBooks = ease(t, 2.4, 3.44) * (1 - ease(t, 3.75, 4.76))

  return {
    ...placeItems(t, aspect),
    time: t,
    lid: openAngle * ease(t, ...contacts.lid) + 0.041 * sin(PI * ease(t, 1.56, 2.1)),
    eye: [target[0] - forward[0] * distance, target[1] - forward[1] * distance, target[2] - forward[2] * distance],
    right: [cos(yaw), 0, -sin(yaw)],
    up: [-sin(yaw) * sin(elevation), cos(elevation), -cos(yaw) * sin(elevation)],
    forward,
    // Резкость переходит на книги, пока они опускаются; на широком экране они ближе, и она сдвинута к ним
    focusDistance: distance - 11 * wide * (1 - aim) - 14 * (1 - 0.12 * wide) * onBooks,
    lens: tan(30 * RADIAN) * tallness(aspect) * zoom,
    aspect,
    power: ease(t, ...contacts.screen),
  }
}

export const motion = {
  duration,
  stillFrom,
  contacts,
  display,
  summit,
  hinge,
  axle,
  glass,
  lidHeight,
  bookSizes,
  phoneAspect,
  finalHeight,
  safe,
  margin,
  finalView,
  frame,
  ease,
}
