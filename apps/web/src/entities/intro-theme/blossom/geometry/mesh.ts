// Материалы террасы и её сетка. Сама сборка общая — stage/mesh.ts
import { createMesh as createStageMesh, type Mesh as StageMesh, type Vector } from '../../stage/mesh'
import type { ItemName } from '../motion'

export { STRIDE } from '../../stage/mesh'
// Стёкла очков прозрачные и рисуются отдельно от оправы
export type GroupName = ItemName | 'lenses'
// Кусок веток с шаром вокруг него: куски вне кадра не рисуются
export type Cluster = { start: number; end: number; center: Vector; radius: number }
export type Mesh = StageMesh<GroupName> & { clusters: Cluster[] }

// Номера читает шейдер (shaders.ts): менять только вместе с ним
export const MATERIAL = {
  paint: 0,
  marble: 1,
  metal: 2,
  lidFrame: 3,
  display: 4,
  ribbon: 6,
  pages: 7,
  cloth: 8,
  speaker: 9,
  // Клавиши: номер в атласе — ряд из 16 и место в ряду
  firstKey: 10,
  cup: 110,
  handle: 111,
  coffee: 112,
  vase: 113,
  petal: 120,
  leaf: 121,
  wood: 122,
  bud: 123,
  filament: 124,
  pollen: 125,
  stone: 130,
  gold: 131,
  tortoise: 132,
  lens: 133,
  pedestal: 134,
} as const

export const createMesh = () => createStageMesh<GroupName>()
export type MeshBuilder = ReturnType<typeof createMesh>
