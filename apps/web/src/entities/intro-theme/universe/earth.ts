import globeUrl from './globe.webp'

// В текстуре уже рассчитаны сферическая проекция Blue Marble и освещение терминатора.
export function createEarth() {
  const globe = new Image()
  globe.src = globeUrl

  function draw(ctx: CanvasRenderingContext2D, radius: number, turn: number) {
    ctx.save()
    ctx.rotate(turn)
    const air = ctx.createRadialGradient(0, 0, radius * 0.96, 0, 0, radius * 1.18)
    air.addColorStop(0, '#d6f6ff')
    air.addColorStop(0.18, '#7fcbff')
    air.addColorStop(0.22, '#387ffd99')
    air.addColorStop(0.35, '#185cda44')
    air.addColorStop(1, '#17469900')
    ctx.fillStyle = air
    ctx.fillRect(-radius * 1.2, -radius * 1.2, radius * 2.4, radius * 2.4)
    if (globe.naturalWidth) ctx.drawImage(globe, -radius, -radius, radius * 2, radius * 2)
    ctx.restore()
  }

  return { globe, draw }
}
