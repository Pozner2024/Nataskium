// Текстуры сцены: телефону — small, компьютеру — full
import { loadImage } from '../stage/loadImage'
import canopy from './art/canopy.webp'
import coastFull from './art/coast-full.webp'
import coastSmall from './art/coast-small.webp'
import duskFull from './art/dusk-full.webp'
import duskSmall from './art/dusk-small.webp'
import petals from './art/petals.webp'

export type ArtName = 'coast' | 'dusk' | 'petals' | 'canopy'
export type Art = Record<ArtName, HTMLImageElement>
export type ArtSize = 'full' | 'small'

// Лепестки и крона — один файл на оба размера: цветы не упрощаются
const FILES: Record<ArtSize, Record<ArtName, string>> = {
  full: { coast: coastFull, dusk: duskFull, petals, canopy },
  small: { coast: coastSmall, dusk: duskSmall, petals, canopy },
}

export async function loadArt(size: ArtSize, signal: AbortSignal): Promise<Art> {
  signal.throwIfAborted()
  const files = FILES[size]
  const load = (name: ArtName) => loadImage(files[name], signal)
  const [coast, dusk, petal, crown] = await Promise.all([load('coast'), load('dusk'), load('petals'), load('canopy')])
  return { coast, dusk, petals: petal, canopy: crown }
}
