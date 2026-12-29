// Текстуры сцены: телефону — small, компьютеру — full
import { loadImage } from '../stage/loadImage'
import lakeFull from './art/lake-full.webp'
import lakeSmall from './art/lake-small.webp'
import leaves from './art/leaves.webp'
import roomFull from './art/room-full.webp'
import roomSmall from './art/room-small.webp'

export type ArtName = 'room' | 'lake' | 'leaves'
export type Art = Record<ArtName, HTMLImageElement>
export type ArtSize = 'full' | 'small'

const FILES: Record<ArtSize, Record<ArtName, string>> = {
  full: { room: roomFull, lake: lakeFull, leaves },
  small: { room: roomSmall, lake: lakeSmall, leaves },
}

export async function loadArt(size: ArtSize, signal: AbortSignal): Promise<Art> {
  signal.throwIfAborted()
  const files = FILES[size]
  const [room, lake, leaf] = await Promise.all([loadImage(files.room, signal), loadImage(files.lake, signal), loadImage(files.leaves, signal)])
  return { room, lake, leaves: leaf }
}
