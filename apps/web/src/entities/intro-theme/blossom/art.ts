// Текстуры сцены: телефону — small, компьютеру — full
import { loadImage } from '../stage/loadImage'
import bark from './art/bark.webp'
import coastFull from './art/coast-full.webp'
import coastSmall from './art/coast-small.webp'
import duskFull from './art/dusk-full.webp'
import duskSmall from './art/dusk-small.webp'
import marble from './art/marble.webp'
import petals from './art/petals.webp'
import plaster from './art/plaster.webp'

export type ArtName = 'coast' | 'dusk' | 'petals' | 'marble' | 'plaster' | 'bark'
export type Art = Record<ArtName, HTMLImageElement>
export type ArtSize = 'full' | 'small'

// Лепестки — один файл на оба размера: цветы не упрощаются
const SHARED = { petals, marble, plaster, bark }
const FILES: Record<ArtSize, Record<ArtName, string>> = {
  full: { coast: coastFull, dusk: duskFull, ...SHARED },
  small: { coast: coastSmall, dusk: duskSmall, ...SHARED },
}

export async function loadArt(size: ArtSize, signal: AbortSignal): Promise<Art> {
  signal.throwIfAborted()
  const files = FILES[size]
  const names = Object.keys(files) as ArtName[]
  const images = await Promise.all(names.map((name) => loadImage(files[name], signal)))
  return Object.fromEntries(names.map((name, i) => [name, images[i]])) as Art
}
