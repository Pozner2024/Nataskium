import type { Photo } from './film'
import type { Monument } from './shapes'
import castle from './light-castle.webp'
import locomotive from './light-locomotive.webp'
import pyramid from './light-pyramid.webp'
import temple from './light-temple.webp'

const FILES: Record<Monument, string> = { pyramid, temple, castle, locomotive }

// Пиксели читает страница, а не воркер: холст в воркере есть не во всех браузерах
export async function loadPhoto(monument: Monument): Promise<Photo> {
  const image = new Image()
  image.src = FILES[monument]
  await image.decode()
  const { naturalWidth: width, naturalHeight: height } = image
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Снимок света не прочитан')
  context.drawImage(image, 0, 0)
  return { width, height, data: context.getImageData(0, 0, width, height).data }
}
