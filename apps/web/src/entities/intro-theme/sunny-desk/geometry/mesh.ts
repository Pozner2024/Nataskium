// Материалы стола; сама сборка сетки общая — stage/mesh.ts
import { createMesh as createStageMesh, type Group as StageGroup, type Mesh as StageMesh } from '../../stage/mesh'
import type { ItemName } from '../motion'

export { STRIDE } from '../../stage/mesh'
export type Group = StageGroup<ItemName>
export type Mesh = StageMesh<ItemName>

// Номера читает шейдер (shaders.ts): менять только вместе с ним
export const MATERIAL = {
  paint: 0,
  wood: 1,
  metal: 2,
  lidFrame: 3,
  display: 4,
  mouse: 6,
  pages: 7,
  cloth: 8,
  speaker: 9,
  // Клавиши: номер в атласе — ряд из 16 и место в ряду
  firstKey: 10,
  cover: 108,
  cork: 109,
  cup: 110,
  handle: 111,
  coffee: 112,
  pot: 113,
  leaf: 115,
  firstSpine: 116,
  ribbon: 119,
} as const

export const createMesh = () => createStageMesh<ItemName>()
export type MeshBuilder = ReturnType<typeof createMesh>
