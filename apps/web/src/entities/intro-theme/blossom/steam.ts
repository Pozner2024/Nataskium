// Пар над чашкой: мягкие облачка на отдельном холсте поверх сцены
import type { Vector } from '../stage/mesh'
import { motion, type Pose } from './motion'

export type Steam = { draw: (pose: Pose, width: number, height: number) => void; dispose: () => void }

const PUFFS = 51
const GOLDEN_ANGLE = 2.4
const PUFF_SIZE = 64
// Пар размыт, поэтому хватает половины точек сцены
const SHARPNESS = 0.5
const { PI, sin, cos } = Math

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Одно облачко рисуется заранее: полсотни градиентов в каждом кадре дороги для телефона
function paintPuff(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PUFF_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Нет холста для пара')
  const middle = PUFF_SIZE / 2
  const puff = ctx.createRadialGradient(middle, middle, 0, middle, middle, middle)
  puff.addColorStop(0, '#fffdf4')
  puff.addColorStop(1, '#fffdf400')
  ctx.fillStyle = puff
  ctx.fillRect(0, 0, PUFF_SIZE, PUFF_SIZE)
  return canvas
}

export function createSteam(ctx: CanvasRenderingContext2D): Steam {
  const { canvas } = ctx
  const puff = paintPuff()

  function draw(pose: Pose, sceneWidth: number, sceneHeight: number) {
    const { time: t, items, eye, right, up, forward, lens } = pose
    const opacity = motion.ease(t, 6.28, 6.72) * (1 - motion.ease(t, 9.69, 10.39))
    // Пустой холст поверх сцены браузер всё равно накладывал бы в каждом кадре
    canvas.style.visibility = opacity ? '' : 'hidden'
    if (!opacity) return
    const width = Math.ceil(sceneWidth * SHARPNESS)
    const height = Math.ceil(sceneHeight * SHARPNESS)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    ctx.clearRect(0, 0, width, height)
    const [x, y, z] = items.mug
    for (let i = 0; i < PUFFS; i++) {
      const angle = i * GOLDEN_ANGLE
      const age = ((t - 6.15) * 0.51 + i * 0.171) % 1
      const spread = 1.35 + 0.53 * age
      const point: Vector = [
        x + spread * cos(angle) + sin(age * 6 + t * 2) + age * sin(age * 12 + t) - eye[0],
        y + 8.25 + age * 15 - eye[1],
        z + spread * sin(angle) + 0.48 * cos(age * 6 + t) - eye[2],
      ]
      const scale = height / (2 * lens * dot(point, forward))
      if (scale <= 0) continue
      const radius = scale * (0.76 + 2.19 * age)
      ctx.globalAlpha = opacity * 0.096 * sin(PI * age)
      ctx.drawImage(puff, width * 0.5 + scale * dot(point, right) - radius, height * 0.5 - scale * dot(point, up) - radius, 2 * radius, 2 * radius)
    }
  }

  return {
    draw,
    dispose() {
      canvas.width = canvas.height = 0
      puff.width = puff.height = 0
    },
  }
}
