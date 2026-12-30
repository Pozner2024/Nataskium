// Лепестки на фоне задания: один падает на воду после ответа, облако проносится перед результатом
import { CROP } from './crop'

export type Petal = { x: number; y: number; size: number; angle: number; squash: number; alpha: number; isPink: boolean }
// Круг на воде вокруг упавшего лепестка
export type Ripple = { x: number; y: number; radius: number; alpha: number }
type Point = readonly [x: number, y: number]
type Size = { width: number; height: number }
export type Drop = { from: Point; to: Point; sway: number; turn: number; phase: number }
export type GustPetal = {
  delay: number
  seconds: number
  // Доли ширины и высоты окна
  from: Point
  to: Point
  // Общая дуга ветра и собственные завихрения
  arc: number
  curl: number
  curls: number
  size: number
  turn: number
  flutter: number
  phase: number
  isPink: boolean
}

const { sin, cos, max, min, PI } = Math
const clamp = (x: number) => max(0, min(1, x))
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const smooth = (u: number) => clamp(u) ** 2 * (3 - 2 * clamp(u))

// Дальше всё в долях картинки dusk: цветы, от которых отрывается лепесток, и вода, на которую он ложится
const FLOWERS: readonly Point[] = [[0.47, 0.2], [0.53, 0.23], [0.42, 0.19], [0.25, 0.27], [0.88, 0.42], [0.1, 0.24], [0.94, 0.41], [0.83, 0.31]]
const WATER = { left: 0.36, right: 0.95, top: 0.8, bottom: 0.84 }
const EDGE = 0.03

const DROP_SIZE = 0.052
const FALL_S = 3.4
const FLOAT_S = 2.6
const RIPPLE_S = 1.9
const RIPPLE_DELAYS = [0, 0.38]
export const DROP_S = FALL_S + FLOAT_S

export const GUST_S = 3.8
const GUST_COUNT = 110
// Часть лепестков ветер срывает с ветки вверху, остальные приносит слева
const FROM_BRANCH = 0.3

// Где картинка лежит в окне: то же, что background-size в BlossomScene.vue
function placePicture({ width, height }: Size) {
  const tall = max((CROP['--by-height'] * height) / 100, (CROP['--by-width'] * width) / 100)
  const wide = tall * CROP['--ratio']
  return { left: (width - wide) / 2, top: (height - tall) / 2, wide, tall }
}

// Видимая часть картинки по горизонтали
function seenRange(size: Size): [number, number] {
  const { left, wide } = placePicture(size)
  return [-left / wide + EDGE, (size.width - left) / wide - EDGE]
}

export function createDrop(size: Size, last: Drop | undefined, random = Math.random): Drop {
  const [start, end] = seenRange(size)
  const seen = FLOWERS.filter(([x]) => x > start && x < end)
  const fresh = seen.filter((flower) => flower !== last?.from)
  const flowers = fresh.length ? fresh : FLOWERS.slice(0, 1)
  const from = flowers[Math.floor(random() * flowers.length)]!
  const drift = mix(-0.09, 0.09, random())
  const x = max(max(WATER.left, start), min(min(WATER.right, end), from[0] + drift))
  return {
    from,
    to: [x, mix(WATER.top, WATER.bottom, random())],
    sway: mix(0.018, 0.034, random()) * (random() < 0.5 ? -1 : 1),
    turn: mix(2, 3.6, random()) * (random() < 0.5 ? -1 : 1),
    phase: random() * PI,
  }
}

export function moveDrop({ from, to, sway, turn, phase }: Drop, seconds: number, size: Size): { petal: Petal; ripples: Ripple[] } {
  const { left, top, wide, tall } = placePicture(size)
  const u = clamp(seconds / FALL_S)
  const drop = u * u * (1.9 - 0.9 * u)
  // У самой воды качание стихает, и лепесток ложится плашмя
  const free = smooth(u / 0.2) * (1 - smooth((u - 0.8) / 0.2))
  const afloat = max(0, seconds - FALL_S)
  const x = left + wide * (mix(from[0], to[0], smooth(u)) + sway * free * sin(9 * u + phase) + 0.0035 * afloat)
  const y = top + tall * (mix(from[1], to[1], drop) + 0.012 * free * sin(15 * u))
  const isRipple = (delay: number) => afloat > delay && afloat < delay + RIPPLE_S
  return {
    petal: {
      x,
      y,
      size: tall * DROP_SIZE * mix(1, 0.62, drop),
      angle: phase + turn * smooth(u),
      squash: mix(1, mix(0.34, 0.3 + 0.7 * Math.abs(cos(8 * u + phase)), free), smooth(u / 0.12)),
      alpha: smooth(u / 0.05) * (1 - smooth((afloat - 1) / (FLOAT_S - 1))),
      isPink: false,
    },
    ripples: RIPPLE_DELAYS.filter(isRipple).map((delay) => {
      const age = (afloat - delay) / RIPPLE_S
      return { x, y, radius: tall * mix(0.012, 0.075, 1 - (1 - age) ** 2), alpha: 0.55 * (1 - age) ** 1.5 }
    }),
  }
}

// Порыв: несколько первых лепестков, волна и отставшие. Дальние мельче и медленнее, поэтому облако растягивается
export function createGust(random = Math.random): GustPetal[] {
  const sign = () => (random() < 0.5 ? -1 : 1)
  return Array.from({ length: GUST_COUNT }, () => {
    const near = random() ** 2.6
    const isFromBranch = random() < FROM_BRANCH
    const y = mix(-0.05, 0.95, random())
    return {
      // Сумма случайных: посередине густо, по краям редко
      delay: max(0, (1.7 * (random() + random() + random())) / 3 - 0.25),
      seconds: mix(2.1, 1.15, near) * mix(0.85, 1.05, random()),
      from: isFromBranch ? [mix(0.05, 0.75, random()), -0.12] : [-0.12, y],
      to: [1.15, isFromBranch ? mix(0.25, 1, random()) : y + mix(-0.3, 0.25, random())],
      arc: mix(0.03, 0.15, random()),
      curl: mix(0.02, 0.095, random()) * sign(),
      curls: mix(0.7, 1.9, random()),
      size: mix(0.022, 0.115, near),
      turn: mix(1, 5.5, random()) * sign(),
      flutter: mix(4, 11, random()),
      phase: random() * 2 * PI,
      isPink: random() < 0.15,
    }
  })
}

export function moveGust(item: GustPetal, now: number, { width, height }: Size): Petal | null {
  const u = (now - item.delay) / item.seconds
  if (u <= 0 || u >= 1) return null
  const scale = mix(min(width, height), height, 0.35)
  // Ветер подхватывает не сразу и несёт рывками, у каждого своими
  const carried = u ** 1.35 + 0.035 * sin(2 * PI * u) * sin(item.phase)
  const spin = 2 * PI * item.curls * u + item.phase
  // Завихрение нарастает к середине пути, у краёв экрана его нет
  const curl = scale * item.curl * sin(PI * u)
  return {
    x: width * mix(item.from[0], item.to[0], carried) + curl * cos(spin),
    y: height * (mix(item.from[1], item.to[1], u) - item.arc * sin(PI * u)) + curl * sin(spin),
    size: scale * item.size,
    angle: item.phase + item.turn * u,
    squash: 0.22 + 0.78 * Math.abs(cos(item.flutter * u + item.phase)),
    alpha: 1,
    isPink: item.isPink,
  }
}

// Лепестки в верхнем ряду petals.webp: бледный и яркий
const CUTS = { y: 14, width: 338, height: 354, pale: 22, pink: 407 }
const SPRITE_SIZE = 192
// Закат теплее лепестков террасы
const SUNSET = 'rgb(255 176 150 / 0.3)'

export type Sprites = { pale: HTMLCanvasElement; pink: HTMLCanvasElement }

export function cutSprites(sheet: HTMLImageElement): Sprites {
  const cut = (x: number) => {
    const sprite = document.createElement('canvas')
    sprite.width = sprite.height = SPRITE_SIZE
    const ctx = sprite.getContext('2d')
    if (!ctx) return sprite
    ctx.drawImage(sheet, x, CUTS.y, CUTS.width, CUTS.height, 0, 0, SPRITE_SIZE, SPRITE_SIZE)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = SUNSET
    ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE)
    return sprite
  }
  return { pale: cut(CUTS.pale), pink: cut(CUTS.pink) }
}

export function drawPetal(ctx: CanvasRenderingContext2D, sprites: Sprites, { x, y, size, angle, squash, alpha, isPink }: Petal) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  // Сплющивание по вертикали экрана: лепесток виден под углом
  ctx.scale(1, squash)
  ctx.rotate(angle)
  ctx.drawImage(isPink ? sprites.pink : sprites.pale, -size / 2, -size / 2, size, size)
  ctx.restore()
}

const RIPPLE_FLATNESS = 0.24

export function drawRipple(ctx: CanvasRenderingContext2D, { x, y, radius, alpha }: Ripple) {
  ctx.beginPath()
  ctx.ellipse(x, y, radius, radius * RIPPLE_FLATNESS, 0, 0, 2 * PI)
  ctx.lineWidth = 1.5
  ctx.strokeStyle = `rgb(255 244 236 / ${alpha})`
  ctx.stroke()
}
