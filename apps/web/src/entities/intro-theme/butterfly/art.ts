// Текстуры сцены: телефону — small, компьютеру — full
import { loadImage } from '../stage/loadImage'
import ambientFull from './art/ambient-full.webp'
import ambientSmall from './art/ambient-small.webp'
import booksFull from './art/books-full.webp'
import booksSmall from './art/books-small.webp'
import gardenFull from './art/garden-full.webp'
import gardenSmall from './art/garden-small.webp'
import mask from './art/mask.webp'
import materialsFull from './art/materials-full.webp'
import materialsSmall from './art/materials-small.webp'
import spritesFull from './art/sprites-full.webp'
import spritesSmall from './art/sprites-small.webp'
import textbookFull from './art/textbook-full.webp'
import textbookSmall from './art/textbook-small.webp'
import wingsFull from './art/wings-full.webp'
import wingsSmall from './art/wings-small.webp'

export type ArtName = 'garden' | 'wings' | 'materials' | 'books' | 'ambient' | 'textbook' | 'mask' | 'sprites'
export type Art = Record<ArtName, HTMLImageElement>
export type ArtSize = 'full' | 'small'

const FILES: Record<ArtSize, Record<ArtName, string>> = {
  full: {
    garden: gardenFull,
    wings: wingsFull,
    materials: materialsFull,
    books: booksFull,
    ambient: ambientFull,
    textbook: textbookFull,
    mask,
    sprites: spritesFull,
  },
  small: {
    garden: gardenSmall,
    wings: wingsSmall,
    materials: materialsSmall,
    books: booksSmall,
    ambient: ambientSmall,
    textbook: textbookSmall,
    mask,
    sprites: spritesSmall,
  },
}

export async function loadArt(size: ArtSize, signal: AbortSignal): Promise<Art> {
  signal.throwIfAborted()
  const entries = Object.entries(FILES[size]).map(async ([name, source]) => [name, await loadImage(source, signal)] as const)
  return Object.fromEntries(await Promise.all(entries)) as Art
}
