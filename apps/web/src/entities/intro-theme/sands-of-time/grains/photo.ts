import { hasWeakGraphics } from '../../stage/weakGraphics'
import type { FilmSize, Photo } from './film'
import type { Monument } from './shapes'
import castle from './light-castle.webp'
import locomotive from './light-locomotive.webp'
import pyramid from './light-pyramid.webp'
import temple from './light-temple.webp'

const FILES: Record<Monument, string> = { pyramid, temple, castle, locomotive }

// Пиксели читает страница, а не воркер: холст в воркере есть не во всех браузерах
export async function loadPhoto(monument: Monument, film: FilmSize): Promise<Photo> {
  const image = new Image()
  image.src = FILES[monument]
  await image.decode()
  const { width, height } = hasWeakGraphics() ? film : { width: image.naturalWidth, height: image.naturalHeight }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Снимок света не прочитан')
  // develop берёт ближайшую точку снимка. Не смешиваем свет постройки с фоном у её края.
  context.imageSmoothingEnabled = false
  context.drawImage(image, 0, 0, width, height)
  return { width, height, data: context.getImageData(0, 0, width, height).data }
}
