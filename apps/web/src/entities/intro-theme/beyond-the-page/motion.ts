// Моменты интро, секунды от начала показа: по ним же собрана дорожка intro.mp3
import { smooth } from './vector'

const bookFrom = 1.55
const tunnelFrom = 4

export const motion = {
  duration: 8.7,
  // Проход мимо шкафа к книге
  walk: 1.25,
  // Раскрытие: обложка, затем листы один за другим
  book: { from: bookFrom, cover: 1, leafLag: 0.12, leafStep: 0.066, leaf: 0.76, settled: 3.25 },
  // Строки отрываются от страницы: первая висит над книгой, остальные улетают в кольца
  lines: { from: [2.77, 3.35, 4.2, 4.35, 4.3, 4.45], hover: 1.35, hoverStep: 0.007, ring: 1.05, ringStep: 0.004 },
  tunnel: { from: tunnelFrom, turn: 1.25, fly: 3.35 },
  // Буквы вихрем уходят в узор вокруг задания
  scatter: { from: 6.5, spread: 0.55, length: 1.5 },
} as const

// Комната гаснет, пока камера входит в тоннель
export const darkness = (seconds: number) => smooth(tunnelFrom + 0.5, tunnelFrom + 1.7, seconds)
// Узкий экран — 1, широкий — 0
export const tallness = (aspect: number) => smooth(1.45, 0.8, aspect)
