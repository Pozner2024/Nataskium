export type Context = CanvasRenderingContext2D
export const TAU = Math.PI * 2
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export function ramp(a: number, b: number, t: number) {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return f * f * (3 - 2 * f)
}

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Спрайты света рассчитываются один раз, включая мягкую расфокусировку по глубине.
export function sprite(colors: string[], lit = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(lit ? 61 : 96, lit ? 53 : 96, 0, 96, 96, 96)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(96, 96, 96, 0, TAU)
  ctx.fill()
  return canvas
}

export function stamp(ctx: Context, img: CanvasImageSource, x: number, y: number, radius: number, opacity = 1) {
  if (radius < 0.25 || opacity <= 0) return
  const alpha = ctx.globalAlpha
  ctx.globalAlpha = alpha * Math.min(1, opacity)
  ctx.drawImage(img, x - radius, y - radius, radius * 2, radius * 2)
  ctx.globalAlpha = alpha
}
