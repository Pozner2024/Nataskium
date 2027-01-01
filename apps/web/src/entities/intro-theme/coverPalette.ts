import { findTheme } from './catalog'
import type { IntroThemeKey } from './types'

// Цвета карточки обложки (ADR 0033): каркас у всех тем общий, тема меняет только их.
// tint — цвет стартового экрана под карточкой, приглушённый под текст; каналы «r g b» для rgb(var(--cover-tint) / alpha)
export type CoverPalette = {
  tint: string
  line: string
  text: string
  muted: string
  badge: string
  badgeText: string
  button: string
  buttonText: string
}

const COVER_PALETTES: Record<IntroThemeKey, CoverPalette> = {
  stereometry: {
    tint: '243 239 239', line: '#a79cc0', text: '#242744', muted: '#33365a',
    badge: '#ffd3a6', badgeText: '#242744', button: '#bfe6cf', buttonText: '#242744',
  },
  cube: {
    tint: '6 8 18', line: '#d8b87d', text: '#ffffff', muted: '#f1f3f8',
    badge: '#c9d3e6', badgeText: '#131927', button: '#ffc65c', buttonText: '#131927',
  },
  'nataskium-night': {
    tint: '23 27 58', line: '#4573f4', text: '#ffffff', muted: '#f1f3fb',
    badge: '#e98d34', badgeText: '#1a2140', button: '#7cc858', buttonText: '#1a2140',
  },
  'nataskium-day': {
    tint: '250 251 254', line: '#4573f4', text: '#1a2140', muted: '#2b3154',
    badge: '#e98d34', badgeText: '#1a2140', button: '#7cc858', buttonText: '#1a2140',
  },
  'probability-light': {
    tint: '248 248 248', line: '#8d9099', text: '#141518', muted: '#2c2f3a',
    badge: '#d3d5dc', badgeText: '#141518', button: '#141518', buttonText: '#ffffff',
  },
  'probability-dark': {
    tint: '30 32 34', line: '#85878c', text: '#f5f6f8', muted: '#f0f1f3',
    badge: '#4a4d55', badgeText: '#ffffff', button: '#ffffff', buttonText: '#141518',
  },
  mechanics: {
    tint: '24 26 29', line: '#b08b65', text: '#f4f3f1', muted: '#f4f0ea',
    badge: '#e0b48a', badgeText: '#17181b', button: '#ffd6a3', buttonText: '#17181b',
  },
  'nature-of-light': {
    tint: '216 233 243', line: '#789ab2', text: '#163149', muted: '#3a566c',
    badge: '#c5dfed', badgeText: '#163149', button: '#285878', buttonText: '#ffffff',
  },
  matrix: {
    tint: '8 34 25', line: '#5aa585', text: '#ffffff', muted: '#eafaf3',
    badge: '#1f7454', badgeText: '#ffffff', button: '#c3ffe5', buttonText: '#04291f',
  },
  'sands-of-time': {
    tint: '34 28 20', line: '#a88c62', text: '#f6eedf', muted: '#f8f1e4',
    badge: '#9c4c2a', badgeText: '#ffffff', button: '#e6c48c', buttonText: '#231b13',
  },
  crystallization: {
    tint: '22 28 34', line: '#7f95b8', text: '#eaf1fc', muted: '#eef4fd',
    badge: '#2f5fa8', badgeText: '#ffffff', button: '#b9d3f7', buttonText: '#0f1a2e',
  },
  universe: {
    tint: '9 16 30', line: '#7f9cc4', text: '#ffffff', muted: '#f0f4fb',
    badge: '#ffdcae', badgeText: '#101d32', button: '#d3ecff', buttonText: '#101d32',
  },
  'beyond-the-page': {
    tint: '34 23 18', line: '#b39f80', text: '#ffffff', muted: '#f6f1ea',
    badge: '#8e2f2a', badgeText: '#ffffff', button: '#f5e8d1', buttonText: '#0c1625',
  },
  butterfly: {
    tint: '251 245 233', line: '#8f7f66', text: '#243e30', muted: '#3b4a3c',
    badge: '#e9c795', badgeText: '#3a2612', button: '#7a4a22', buttonText: '#ffffff',
  },
  'sunny-desk': {
    tint: '255 247 232', line: '#a67c4a', text: '#3a2a1c', muted: '#4b3a2b',
    badge: '#f3d9a8', badgeText: '#3d2b18', button: '#2549c5', buttonText: '#ffffff',
  },
  blossom: {
    tint: '255 244 241', line: '#a9728a', text: '#3b2430', muted: '#553a47',
    badge: '#f6c9d3', badgeText: '#4a1d30', button: '#a3305c', buttonText: '#ffffff',
  },
  'knowledge-engine': {
    tint: '16 18 22', line: '#a68a54', text: '#ffffff', muted: '#fafbfc',
    badge: '#e2e5e8', badgeText: '#101216', button: '#c6a66b', buttonText: '#101216',
  },
  chalkboard: {
    tint: '16 43 37', line: '#82948a', text: '#f2f0e8', muted: '#d7ddd5',
    badge: '#d7ddd5', badgeText: '#102b25', button: '#f2f0e8', buttonText: '#183d32',
  },
}

export function findCoverPalette(key: unknown): CoverPalette {
  return COVER_PALETTES[findTheme(key).key]
}
