// Атлас текстур, который рисуется кодом: клавиши, кофе и цветущая крона для отражения в тёмном экране
const ATLAS = 2048
const FULL_CIRCLE = Math.PI * 2

const KEYS = [
  ['esc', '☼', '☀', '▦', '⌕', '◉', '☾', '◀', '▶', '▶▶', '◁', '−', '+', '○'],
  [...'~1234567890-=', '⌫'],
  ['⇥', ...'QWERTYUIOP[]\\'],
  ['⇪', ...'ASDFGHJKL;', "'", '↵'],
  ['⇧', ...'ZXCVBNM,./', '⇧'],
  ['◎', '⌃', '⌥', '⌘', '', '⌘', '⌥', '◂', '▴', '▸'],
]
const KEY_SIZE = 128
const COFFEE = [[0, '#c37541'], [0.76, '#aa582c'], [0.9, '#773515'], [0.96, '#cc8550'], [1, '#552b1a']] as const
const LEAF = 'M-4 30 C30 -9 169 6 199 -110 C212 -9 110 33 -4 42'
const HEART = 'M0 -95 C-225 -232 -23 -280 0 -225 C34 -280 221 -227 0 -95 M-13 -145 Q-28 15 0 294 Q14 32 12 -145'

function drawKeys(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#28272b'
  ctx.fillRect(0, 0, ATLAS, 1024)
  ctx.fillStyle = '#fff9ed'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  KEYS.forEach((row, j) => row.forEach((key, i) => {
    ctx.font = j ? '500 45px sans-serif' : '500 40px sans-serif'
    ctx.fillText(key, KEY_SIZE * i + 64, KEY_SIZE * j + 65)
  }))
}

// Розетта латте в кольце пенки
function drawCoffee(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(1664, 1408)
  const coffee = ctx.createRadialGradient(-26, 12, 32, 0, 0, 385)
  for (const [offset, color] of COFFEE) coffee.addColorStop(offset, color)
  ctx.beginPath()
  ctx.ellipse(0, 0, 385, 385, 0, 0, FULL_CIRCLE)
  ctx.fillStyle = coffee
  ctx.fill()
  ctx.rotate(-0.53)
  ctx.fillStyle = '#fff2cd'
  for (let i = 0; i < 10; i++) {
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(0, 197 - 41 * i)
      ctx.scale((side * (119 + 122 * Math.sin(i * 0.36))) / 200, 1)
      ctx.fill(new Path2D(LEAF))
      ctx.restore()
    }
  }
  ctx.fillStyle = '#fff6de'
  ctx.fill(new Path2D(HEART))
  ctx.restore()
}

// Координаты в шейдере — доли атласа, поэтому на телефоне он вдвое меньше
export function createAtlas(canopy: HTMLImageElement, isLight: boolean): HTMLCanvasElement {
  const scale = isLight ? 0.5 : 1
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = ATLAS * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Нет холста для текстур')
  ctx.scale(scale, scale)
  drawKeys(ctx)
  drawCoffee(ctx)
  ctx.drawImage(canopy, 0, 1024, 1264, 1024)
  return canvas
}
