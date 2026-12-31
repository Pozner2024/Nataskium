import type { IntroEntrance, IntroSound } from '../types'

const BUILD_MS = 970
const MAX_OUTLINES = 16
const TRACE = '#90ffd0'
const TOKENS = ['0x2A', '1010', 'x++', '0xFF', 'a ^ b', 'n << 2']
const OUTLINE_OFFSET = 6
const OVERLAY_PAD = 18

// Контуры вычисляются по настоящей карточке и ответам, а не по размерам кадра WebGL.
function contours(card: HTMLElement, items: HTMLElement[]) {
  const bounds = card.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const layer = document.createElement('canvas')
  const width = bounds.width + OVERLAY_PAD * 2
  const height = bounds.height + OVERLAY_PAD * 2
  const ratio = Math.min(1.5, window.devicePixelRatio || 1, 1500 / Math.max(width, height))
  layer.width = Math.max(1, Math.round(width * ratio))
  layer.height = Math.max(1, Math.round(height * ratio))
  const ctx = layer.getContext('2d')
  if (!ctx) return
  layer.setAttribute('aria-hidden', 'true')
  layer.dataset.matrixAssembly = ''
  Object.assign(layer.style, {
    position: 'absolute',
    left: `-${OVERLAY_PAD}px`,
    top: `-${OVERLAY_PAD}px`,
    width: `${width}px`,
    height: `${height}px`,
    pointerEvents: 'none',
  })
  ctx.scale(ratio, ratio)
  ctx.translate(OVERLAY_PAD, OVERLAY_PAD)
  ctx.strokeStyle = TRACE
  ctx.fillStyle = TRACE
  ctx.font = '10px monospace'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = TRACE
  ctx.shadowBlur = 3

  // Символы образуют будущий периметр именно там, где он останется после анимации.
  const style = getComputedStyle(card)
  const pad = (Number.parseFloat(style.outlineOffset) || OUTLINE_OFFSET) + (Number.parseFloat(style.outlineWidth) || 1) / 2
  const radius = (Number.parseFloat(style.borderTopLeftRadius) || 0) + pad
  ctx.globalAlpha = 0.36
  ctx.beginPath()
  ctx.roundRect(-pad, -pad, bounds.width + 2 * pad, bounds.height + 2 * pad, radius)
  ctx.stroke()
  ctx.globalAlpha = 0.78
  for (let x = 14, i = 0; x < bounds.width - 22; x += 38, i++) {
    ctx.fillText(TOKENS[i % TOKENS.length]!, x, -pad)
    ctx.fillText(TOKENS[(i + 2) % TOKENS.length]!, x, bounds.height + pad)
  }
  ctx.textAlign = 'center'
  for (let y = 16, i = 0; y < bounds.height - 16; y += 14, i++) {
    ctx.fillText(String(i % 2), -pad, y)
    ctx.fillText(String((i + 1) % 2), bounds.width + pad, y)
  }
  ctx.textAlign = 'left'

  items.slice(0, MAX_OUTLINES).forEach((item, index) => {
    const box = item.getBoundingClientRect()
    if (box.width < 12 || box.height < 12) return
    const x = box.left - bounds.left
    const y = box.top - bounds.top
    if (item.matches('button, [role="button"]')) {
      ctx.globalAlpha = 0.42
      ctx.beginPath()
      ctx.roundRect(x + 1, y + 1, box.width - 2, box.height - 2, 8)
      ctx.stroke()
    }
    ctx.globalAlpha = 0.68
    if (box.width > 68) ctx.fillText(TOKENS[index % TOKENS.length]!, x + 8, y + Math.min(box.height / 2, 16))
  })

  card.append(layer)
  return layer
}

export function createMatrixEntrance(sound: IntroSound | null): IntroEntrance {
  const animations: Animation[] = []
  let layer: HTMLCanvasElement | undefined

  function cancel() {
    for (const animation of animations) animation.cancel()
    animations.length = 0
    layer?.remove()
    layer = undefined
  }

  return {
    async run({ card, items, onReady }) {
      if (typeof card.animate !== 'function') return onReady()
      const inert = card.inert
      card.inert = true
      try {
        layer = contours(card, items)
        const timing = { duration: BUILD_MS, easing: 'ease-out', fill: 'both' } as const
        const { outlineColor, backgroundColor } = getComputedStyle(card)
        animations.push(card.animate([
          { outlineColor: 'transparent', backgroundColor: 'transparent', offset: 0 },
          { outlineColor: 'transparent', backgroundColor: 'transparent', offset: 0.24 },
          { outlineColor: TRACE, backgroundColor, offset: 0.52 },
          { outlineColor, backgroundColor, offset: 0.82 },
          { outlineColor, backgroundColor, offset: 1 },
        ], timing))
        if (layer) animations.push(layer.animate([
          { transform: 'scale(1.035)', clipPath: 'inset(0 100% 0 0)', opacity: 0.34 },
          { transform: 'scale(1.012)', clipPath: 'inset(0 20% 0 0)', opacity: 0.74, offset: 0.23 },
          { transform: 'scale(1)', clipPath: 'inset(0)', opacity: 0.91, offset: 0.40 },
          { transform: 'scale(1)', clipPath: 'inset(0)', opacity: 0.53, offset: 0.58 },
          { transform: 'scale(1)', clipPath: 'inset(0)', opacity: 0, offset: 0.9 },
          { transform: 'scale(1)', clipPath: 'inset(0)', opacity: 0 },
        ], timing))
        for (const panel of Array.from(card.children)) {
          if (!(panel instanceof HTMLElement) || panel === layer || items.includes(panel) || !items.some(item => panel.contains(item))) continue
          const { backgroundColor: panelColor } = getComputedStyle(panel)
          if (panelColor === 'rgba(0, 0, 0, 0)' || panelColor === 'transparent') continue
          animations.push(panel.animate([
            { backgroundColor: 'transparent', offset: 0 },
            { backgroundColor: 'transparent', offset: 0.2 },
            { backgroundColor: panelColor, offset: 0.6 },
            { backgroundColor: panelColor, offset: 1 },
          ], timing))
        }
        for (const [index, item] of items.slice(0, MAX_OUTLINES).entries()) {
          const start = 0.28 + 0.24 * index / Math.max(1, items.length)
          animations.push(item.animate([
            { opacity: 0, clipPath: 'inset(0 100% 0 0)' },
            { opacity: 0, clipPath: 'inset(0 100% 0 0)', offset: start },
            { opacity: 1, clipPath: 'inset(0)', offset: Math.min(0.92, start + 0.4) },
            { opacity: 1, clipPath: 'inset(0)' },
          ], timing))
        }
        onReady()
        sound?.play('frame')
        await Promise.allSettled(animations.map(animation => animation.finished))
      } finally {
        cancel()
        card.inert = inert
      }
    },
    cancel,
  }
}
