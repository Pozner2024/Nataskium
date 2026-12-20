import type { Component } from 'vue'

export const NAT_SCENE_LOADERS = {
  atom: async () => (await import('./scenes/NatAtom.vue')).default,
  brain: async () => (await import('./scenes/NatBrain.vue')).default,
  bulb: async () => (await import('./scenes/NatBulb.vue')).default,
  cards: async () => (await import('./scenes/NatCards.vue')).default,
  code: async () => (await import('./scenes/NatCode.vue')).default,
  explorer: async () => (await import('./scenes/NatExplorer.vue')).default,
  galaxy: async () => (await import('./scenes/NatGalaxy.vue')).default,
  gear: async () => (await import('./scenes/NatGear.vue')).default,
  geometry: async () => (await import('./scenes/NatGeometry.vue')).default,
  kaleidoscope: async () => (await import('./scenes/NatKaleidoscope.vue')).default,
  letters: async () => (await import('./scenes/NatLetters.vue')).default,
  master: async () => (await import('./scenes/NatMaster.vue')).default,
  music: async () => (await import('./scenes/NatMusic.vue')).default,
  painter: async () => (await import('./scenes/NatPainter.vue')).default,
  puzzle: async () => (await import('./scenes/NatPuzzle.vue')).default,
  saturn: async () => (await import('./scenes/NatSaturn.vue')).default,
  students: async () => (await import('./scenes/NatStudents.vue')).default,
  study: async () => (await import('./scenes/NatStudy.vue')).default,
  teacher: async () => (await import('./scenes/NatTeacher.vue')).default,
} as const satisfies Record<string, () => Promise<Component>>
