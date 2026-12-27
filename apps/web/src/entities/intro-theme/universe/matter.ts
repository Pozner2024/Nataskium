import { mix, ramp, randomStream, sprite, stamp, TAU, type Context } from './optics'

export function createMatter() {
  const random = randomStream(831)
  const ice = sprite(['#ffffff', '#b6e0ff', '#5789bb', '#173568', '#0b152d', '#639ccd'], true)
  const silver = sprite(['#ffffff', '#dae3f3', '#8992b5', '#39365b', '#15182f', '#918dd0'], true)
  const light = sprite(['#ffffff', '#80cdff99', '#448eff33', '#315cef0d', '#315cef00'])
  const mist = sprite(['#cfefff95', '#84bfff66', '#5974d444', '#587bed22', '#426bdd00'])
  const nucleus = Array.from({ length: 16 }, (_, i) => {
    const y = 1 - (i + 0.5) / 8
    const radius = Math.sqrt(1 - y * y)
    return { x: radius * Math.cos(i * 2.4), y, z: radius * Math.sin(i * 2.4), skin: i % 2 ? ice : silver }
  })
  const density = Array.from({ length: 1600 }, () => {
    const angle = random() * TAU
    const z = random() * 2 - 1
    const radius = (random() + random() + random()) * 0.43
    const xy = Math.sqrt(1 - z * z) * radius
    return { x: xy * Math.cos(angle), y: xy * Math.sin(angle), z: z * radius, energy: random() }
  })
  const water = Array.from({ length: 74 }, (_, i) => {
    const angle = i * 2.4
    const radius = Math.sqrt(i) * 2.1
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: i ? (random() - 0.45) * 8 : 0, roll: random() * TAU }
  })

  function molecule(ctx: Context, size: number, roll: number, tilt: number, reveal: number) {
    ctx.save()
    ctx.rotate(roll)
    ctx.globalAlpha *= reveal
    ctx.lineWidth = Math.max(0.7, size * 0.065)
    ctx.strokeStyle = '#9bceff85'
    for (const sign of [-1, 1]) {
      // Угол H–O–H в пространстве — 104,5°. Наклон меняет его проекцию.
      const half = 52.25 * Math.PI / 180
      const x = sign * Math.sin(half) * size * Math.cos(tilt)
      const y = Math.cos(half) * size
      const r = size * (0.19 + sign * Math.sin(tilt) * 0.045)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(x, y)
      ctx.stroke()
      stamp(ctx, light, x, y, r * 2.7, 0.6)
      stamp(ctx, silver, x, y, r)
    }
    stamp(ctx, ice, 0, 0, size * 0.34)
    stamp(ctx, mist, 0, 0, size * 0.79, 0.55)
    ctx.restore()
  }

  return (ctx: Context, t: number) => {
    const orbital = ramp(1.05, 2.28, t)
    const bonds = ramp(2.24, 3.06, t)
    const retreat = Math.exp(-3.9 * ramp(2.86, 4.42, t))
    const turn = t * 0.52
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    ctx.save()
    ctx.globalAlpha *= (1 - ramp(3.68, 4.18, t))
    ctx.rotate(-0.2 + t * 0.09)
    if (bonds > 0) {
      const field = 333 * retreat
      for (const point of water) {
        const depth = point.z * c + point.x * s
        const perspective = 1 + depth * field / 1370
        if (perspective < 0.18) continue
        const size = field / perspective
        const x = (point.x * c - point.z * s) * size
        const y = point.y * size
        if (Math.abs(x) > 1600 || Math.abs(y) > 1600) continue
        ctx.save()
        ctx.translate(x, y)
        const alpha = point.z === 0 ? bonds : ramp(2.85, 3.45, t) * (0.8 - 0.55 * ramp(0, 7, Math.abs(depth)))
        molecule(ctx, size, point.roll + t * 0.21, 0.66 * Math.sin(point.roll + turn), alpha)
        ctx.restore()
      }
    }

    const cloud = 390 * Math.exp(1.6 * (1 - orbital) - 0.92 * bonds) * retreat
    const opacity = ramp(1.08, 1.95, t) * (1 - ramp(2.52, 3.24, t))
    if (opacity > 0) {
      ctx.save()
      ctx.globalAlpha *= opacity
      ctx.globalCompositeOperation = 'lighter'
      stamp(ctx, mist, 0, 0, cloud * 1.13, 0.52)
      ctx.fillStyle = '#9edaff'
      const alpha = ctx.globalAlpha
      for (const p of density) {
        const z = p.z * c + p.x * s
        const perspective = 1 / (1.1 + z * 0.38)
        const x = (p.x * c - p.z * s) * cloud * perspective
        const y = p.y * cloud * perspective
        const r = (0.55 + p.energy * 1.6) * perspective
        ctx.globalAlpha = alpha * (0.13 + p.energy * 0.51)
        if (Math.abs(z) > 0.45) stamp(ctx, light, x, y, r * 4, 0.52)
        else ctx.fillRect(x, y, r, r)
      }
      ctx.restore()
    }

    const scale = 202 * Math.exp(-2.87 * orbital - 1.7 * bonds) * retreat
    const form = ramp(0.18, 1.02, t)
    const particles = nucleus.map(p => ({ ...p, u: p.x * c - p.z * s, depth: p.z * c + p.x * s }))
    const focus = particles[0]!
    const fade = 1 - bonds
    stamp(ctx, light, 0, 0, scale * 2.7, form * fade * 0.65)
    for (const p of particles.sort((a, b) => b.depth - a.depth)) {
      const d = 1 + p.depth * 0.24
      const spread = scale * mix(6, 1, form)
      const x = (p.u - focus.u * (1 - form)) * spread / d
      const y = (p.y - focus.y * (1 - form)) * spread / d
      const lead = p === focus
      const r = scale * 0.425 / d * (lead ? 0.06 + 0.94 * ramp(0, 0.54, t) : 1)
      const alpha = fade * (lead ? ramp(0, 0.19, t) : ramp(0.37, 0.94, t))
      stamp(ctx, p.skin, x, y, r, alpha)
      stamp(ctx, light, x - r * 0.23, y - r * 0.24, r * (lead ? 3.6 : 1.5), alpha * (lead ? 1 - form * 0.83 : 0.15))
    }
    stamp(ctx, light, 0, 0, 79, orbital * fade)
    ctx.restore()
  }
}
