// Карандаш и его тень: рисуются один раз, дальше только переносятся на холст
import { motion } from './motion'

export type Pencil = {
  // Тень размывается заранее под масштаб кадра: фильтр холста есть не во всех Safari
  fit: (scale: number) => void
  draw: (ctx: CanvasRenderingContext2D, t: number, nib: [number, number]) => void
  dispose: () => void
}

const WIDTH = 1300
const HEIGHT = 280
// Остриё карандаша на его холсте
const NIB_X = 10
const NIB_Y = 140
const WOOD = 'M0 0 L362 -108 H1300 V108 H362 Z'
const LEAD = 'M0 0 L121 -40 Q109 -27 130 -17 Q114 -3 130 8 Q113 23 126 41 Z'
const PAINT = 'M362 -108 Q307 -65 357 -31 Q290 0 357 44 Q310 77 362 108 H1300 V-108 Z'
const FIBRES = 3600

const SHADE_ANGLE = 1.07
const SHADE_SCALE = [0.8, 0.32] as const
// Размытие в точках холста, как blur(3px) в прототипе
const SHADE_BLUR = 3
const SHADE_MARGIN = 60
const BLUR_REACH = 3
const BLUR_STEPS_PER_SIGMA = 2

function createSurface(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Нет холста для карандаша')
  return ctx
}

function gradient(fill: CanvasGradient, ...colors: string[]): CanvasGradient {
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color))
  return fill
}

function paintPencil(random: () => number): HTMLCanvasElement {
  const ctx = createSurface(WIDTH, HEIGHT)
  const wood = new Path2D(WOOD)
  ctx.translate(NIB_X, NIB_Y)
  ctx.clip(wood)
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, -108, 0, 108), '#a36331', '#f7d596', '#d59954', '#955221', '#462519')
  ctx.fill(wood)
  for (let i = 0; i < FIBRES; i++) {
    ctx.fillStyle = random() < 0.5 ? '#48271220' : '#ffeba21f'
    ctx.fillRect(random() * 400, random() * 220 - 110, random() * 75, random() * 2)
  }
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, -41, 0, 41), '#16151a', '#777274', '#201d20', '#100d10', '#373033')
  ctx.fill(new Path2D(LEAD))
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, -110, 0, 110), '#192633', '#507088', '#243748', '#0f1926', '#111722')
  ctx.fill(new Path2D(PAINT))
  return ctx.canvas
}

function paintShade(): HTMLCanvasElement {
  const ctx = createSurface(WIDTH + 2 * SHADE_MARGIN, HEIGHT + 2 * SHADE_MARGIN)
  ctx.translate(NIB_X + SHADE_MARGIN, NIB_Y + SHADE_MARGIN)
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 660, 0), '#34252a', '#39293385', '#39304200')
  ctx.fill(new Path2D(WOOD))
  return ctx.canvas
}

// Гауссово размытие вдоль одной оси: сумма сдвинутых копий с весами
function blurAlong(source: HTMLCanvasElement, sigma: number, isVertical: boolean): HTMLCanvasElement {
  const ctx = createSurface(source.width, source.height)
  const reach = BLUR_REACH * BLUR_STEPS_PER_SIGMA
  const taps = Array.from({ length: 2 * reach + 1 }, (_, i) => (i - reach) / BLUR_STEPS_PER_SIGMA)
  const weights = taps.map((tap) => Math.exp(-tap * tap / 2))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  ctx.globalCompositeOperation = 'lighter'
  taps.forEach((tap, i) => {
    ctx.globalAlpha = weights[i]! / total
    ctx.drawImage(source, isVertical ? 0 : tap * sigma, isVertical ? tap * sigma : 0)
  })
  return ctx.canvas
}

function release(canvas: HTMLCanvasElement | undefined) {
  if (canvas) canvas.width = canvas.height = 0
}

export function createPencil(random: () => number): Pencil {
  const body = paintPencil(random)
  const sharpShade = paintShade()
  let shade: HTMLCanvasElement | undefined
  let fitted = 0

  function fit(scale: number) {
    if (scale === fitted) return
    fitted = scale
    release(shade)
    const along = blurAlong(sharpShade, SHADE_BLUR / (SHADE_SCALE[0] * scale), false)
    shade = blurAlong(along, SHADE_BLUR / (SHADE_SCALE[1] * scale), true)
    release(along)
  }

  function draw(ctx: CanvasRenderingContext2D, t: number, [x, y]: [number, number]) {
    const lift = motion.ramp(t, motion.closure, motion.pencilExit)
    const rise = 0.34 * (1 - motion.ramp(t, 0, motion.contact)) + 5 * lift
    ctx.translate(x, y)
    if (shade) {
      ctx.save()
      ctx.rotate(SHADE_ANGLE)
      ctx.scale(...SHADE_SCALE)
      ctx.globalAlpha = 0.35 / (1 + rise * 4)
      ctx.drawImage(shade, -NIB_X - SHADE_MARGIN, -NIB_Y - SHADE_MARGIN)
      ctx.restore()
    }
    ctx.translate(rise * 38, -rise * 50)
    ctx.rotate(-0.63 + 0.046 * Math.sin(t * 2.7))
    ctx.scale(0.44, 0.44)
    ctx.globalAlpha = 1 - lift
    ctx.drawImage(body, -NIB_X, -NIB_Y)
  }

  return {
    fit,
    draw,
    dispose: () => [body, sharpShade, shade].forEach(release),
  }
}
