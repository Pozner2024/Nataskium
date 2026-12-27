import { NATURE_OF_LIGHT_SECONDS, smooth } from './timing'

// Радуга на светлом фоне игры: заранее нарисованный веер, который двигает только CSS (transform и opacity).
// Белый луч идёт снизу и отклоняется призмой: turn = 1 — влево, -1 — вправо. Красный отклоняется слабее всех,
// фиолетовый сильнее; у turn = 0 призма луч не отклоняет, и цвета сходятся в белый
export const SWAP_SECONDS = 1.3

export type Direction = 1 | -1

// Радуга проступает в конце интро, пока свет ещё заполняет экран
const RAINBOW_SECONDS = [NATURE_OF_LIGHT_SECONDS - 0.8, NATURE_OF_LIGHT_SECONDS] as const
export const rainbowOpacity = (seconds: number) => smooth(RAINBOW_SECONDS[0], RAINBOW_SECONDS[1], seconds)

// progress 0–1. from — отклонение в момент нажатия: быстрые переключения продолжаются с текущего места
export function swing(progress: number, direction: Direction, from: number = -direction): number {
  const p = Math.min(1, Math.max(0, progress))
  return from + (direction - from) * p * p * (3 - 2 * p)
}

const SIZE = 640
// Мягкие края шире самого спектра
const MARGIN = 1.3
// Светлый фон окрашивается вычитанием: цвет — это стена, у которой часть света убрана
const HUES = [[1, 0.4, 0.38], [1, 0.64, 0.3], [1, 0.9, 0.32], [0.44, 0.88, 0.5], [0.34, 0.84, 0.94], [0.4, 0.58, 1], [0.66, 0.44, 0.98]] as const
const WALL = 226
const RAINBOW_POWER = 0.92
const BEAM_MARGIN = 2.4
const BEAM_POWER = 0.62
const BEAM_ANGLE = 0.05

// Веер с вершиной внизу посередине: слева фиолетовый, справа красный. Ширину под экран задаёт CSS
export function paintRainbow(canvas: HTMLCanvasElement) {
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (!context) return
  const image = context.createImageData(SIZE, SIZE)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const across = (((x + 0.5) / SIZE) * 2 - 1) * MARGIN / (1 - (y + 0.5) / SIZE)
      const place = 0.5 - across / 2
      const mask = smooth(-0.14, 0.1, place) * (1 - smooth(0.9, 1.14, place))
      if (!mask) continue
      const at = Math.min(1, Math.max(0, place)) * (HUES.length - 1)
      const index = Math.min(Math.floor(at), HUES.length - 2)
      const part = smooth(0, 1, at - index)
      const pixel = (y * SIZE + x) * 4
      for (let channel = 0; channel < 3; channel++) {
        const [a, b] = [HUES[index]![channel]!, HUES[index + 1]![channel]!]
        image.data[pixel + channel] = Math.round(WALL * (a + (b - a) * part))
      }
      image.data[pixel + 3] = Math.round(255 * RAINBOW_POWER * mask)
    }
  }
  context.putImageData(image, 0, 0)
}

// Белый луч: конус с той же вершиной, яркий посередине
export function paintBeam(canvas: HTMLCanvasElement) {
  canvas.width = SIZE / 2
  canvas.height = SIZE / 2
  const context = canvas.getContext('2d')
  if (!context) return
  const image = context.createImageData(canvas.width, canvas.height)
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const across = ((((x + 0.5) / canvas.width) * 2 - 1) * BEAM_MARGIN) / (1 - (y + 0.5) / canvas.height)
      const pixel = (y * canvas.width + x) * 4
      image.data.fill(255, pixel, pixel + 3)
      image.data[pixel + 3] = Math.round(255 * BEAM_POWER * Math.exp(-across * across))
    }
  }
  context.putImageData(image, 0, 0)
}

type Pose = { width: number; beamWidth: number; height: number; fan: string; fanOpacity: number; beam: string; beamOpacity: number }

// Место веера и белого луча на экране width × height; transform-origin обоих — низ посередине (вершина)
export function rainbowPose(turn: number, width: number, height: number): Pose {
  const half = height / 2
  const ratio = width / height
  // На телефоне карточка почти во всю ширину: веер ниже и положе, он целиком виден под ней
  const wide = smooth(0.7, 1.4, ratio)
  const mix = (phone: number, desktop: number) => phone + (desktop - phone) * wide
  const apexX = mix(0.9, 0.35) * ratio
  const apexY = mix(-1.2, -1.5)
  const red = Math.atan2(ratio + apexX, mix(-0.56, 0.5) - apexY)
  const violet = Math.atan2(ratio + apexX, mix(-0.98, -0.86) - apexY)
  const length = (Math.hypot(ratio + apexX, 1 - apexY) + 0.2) * half
  const open = Math.abs(turn)
  const place = `translate(${(width / 2 + apexX * turn * half).toFixed(2)}px, ${((1 - apexY) * half - length).toFixed(2)}px) translateX(-50%) rotate(${((-turn * (red + violet)) / 2).toFixed(5)}rad)`
  const split = smooth(0.08, 0.6, open)
  return {
    width: 2 * MARGIN * Math.tan((violet - red) / 2) * length,
    beamWidth: 2 * BEAM_MARGIN * Math.tan(BEAM_ANGLE) * length,
    height: length,
    fan: `${place} scaleX(${(turn || 0.0001).toFixed(5)})`,
    fanOpacity: split,
    beam: `${place} scaleX(${(Math.tan(BEAM_ANGLE + open * (violet - red) * 0.3) / Math.tan(BEAM_ANGLE)).toFixed(4)})`,
    beamOpacity: 1 - split,
  }
}
