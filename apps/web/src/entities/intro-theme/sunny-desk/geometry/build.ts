// Всё, что стоит на столе, одной сеткой: каждый предмет — своя группа, потому что двигается отдельно
import { buildBook, buildCoaster, buildMouse, buildMug } from './items'
import { buildLaptopBase, buildLaptopLid } from './laptop'
import { createMesh, MATERIAL, type Mesh } from './mesh'
import { buildPlant } from './plant'

export function buildDesk(): Mesh {
  const mesh = createMesh()
  mesh.slab([0, -1.7, -13], { size: [149, 3.4, 122], radius: 2.4, bevel: 0.36, rgb: 0xf5dfc6, material: MATERIAL.wood })
  mesh.finishGroup('desk')
  buildPlant(mesh)
  mesh.finishGroup('plant')
  buildLaptopBase(mesh)
  mesh.finishGroup('base')
  buildLaptopLid(mesh)
  mesh.finishGroup('lid')
  buildMouse(mesh)
  mesh.finishGroup('mouse')
  for (const index of [0, 1, 2] as const) {
    buildBook(mesh, index)
    mesh.finishGroup(`book${index}`)
  }
  buildCoaster(mesh)
  mesh.finishGroup('coaster')
  buildMug(mesh)
  mesh.finishGroup('mug')
  return mesh.finish()
}
