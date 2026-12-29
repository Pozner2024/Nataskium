// Текстуры, которые рисуются кодом: атлас с клавишами, тиснением книг и кофе и картинка на экране ноутбука
const ATLAS = 2048
const DISPLAY_WIDTH = 1586
const DISPLAY_HEIGHT = 972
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
const SPINE_TITLES = ['III', 'II', 'I']
const COFFEE = [[0, '#c37541'], [0.76, '#aa582c'], [0.9, '#773515'], [0.96, '#cc8550'], [1, '#552b1a']] as const
const LEAF = 'M-4 30 C30 -9 169 6 199 -110 C212 -9 110 33 -4 42'
const HEART = 'M0 -95 C-225 -232 -23 -280 0 -225 C34 -280 221 -227 0 -95 M-13 -145 Q-28 15 0 294 Q14 32 12 -145'

function createSurface(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Нет холста для текстур')
  return ctx
}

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

// Маска тиснения: три корешка и рамка на обложке
function drawFoil(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 1024, 768, 1024)
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#fff'
  SPINE_TITLES.forEach((title, i) => {
    const y = 1024 + 64 + 128 * i
    for (const x of [51, 63, 179, 589, 705, 717]) ctx.fillRect(x, y - 64, x === 63 || x === 705 ? 6 : 3, 128)
    ctx.font = 'bold 65px Georgia, serif'
    ctx.fillText(title, 384, y + 3)
    for (const x of [253, 515]) ctx.fillRect(x - 53, y, 106, 2)
  })
  ctx.translate(0, 1408)
  for (const inset of [36, 46]) {
    ctx.lineWidth = inset === 36 ? 4 : 1.75
    ctx.strokeRect(inset, inset + 34, 768 - 2 * inset, 640 - 2 * inset - 34)
  }
  ctx.restore()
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
export function createAtlas(leaves: HTMLImageElement, isLight: boolean): HTMLCanvasElement {
  const scale = isLight ? 0.5 : 1
  const ctx = createSurface(ATLAS * scale, ATLAS * scale)
  ctx.scale(scale, scale)
  drawKeys(ctx)
  drawFoil(ctx)
  drawCoffee(ctx)
  ctx.drawImage(leaves, 776, 1032, 496, 496)
  return ctx.canvas
}

// Дисплей показывает середину картинки озера
export function createWallpaper(lake: HTMLImageElement): HTMLCanvasElement {
  const ctx = createSurface(DISPLAY_WIDTH, DISPLAY_HEIGHT)
  const scale = Math.max(DISPLAY_WIDTH / lake.naturalWidth, DISPLAY_HEIGHT / lake.naturalHeight)
  const width = lake.naturalWidth * scale
  const height = lake.naturalHeight * scale
  ctx.drawImage(lake, (DISPLAY_WIDTH - width) / 2, (DISPLAY_HEIGHT - height) / 2, width, height)
  return ctx.canvas
}
