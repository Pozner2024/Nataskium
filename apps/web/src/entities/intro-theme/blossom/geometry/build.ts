// Терраса одной сеткой: каждый предмет — своя группа, потому что двигается отдельно
import { buildBranches } from './branches'
import { clusterTriangles } from './clusters'
import { createCurves } from './curves'
import { buildPetal, createFlowers } from './flowers'
import { BOOK, buildBook, buildGlasses, buildLenses, buildMug, buildParapet, buildPen, buildTable, buildTerrace, buildVase, JOURNAL } from './items'
import { buildLaptopBase, buildLaptopLid } from './laptop'
import { createMesh, type GroupName, type Mesh } from './mesh'

export function buildBlossom(): Mesh {
  const mesh = createMesh()
  const curves = createCurves(mesh.grid)
  const flowers = createFlowers(mesh.grid, curves)
  const parts: [GroupName, () => void][] = [
    ['parapet', () => buildParapet(mesh)],
    ['terrace', () => buildTerrace(mesh)],
    ['desk', () => buildTable(mesh)],
    ['vase', () => buildVase(mesh)],
    ['petal', () => buildPetal(flowers)],
    ['branches', () => buildBranches(flowers, curves)],
    ['base', () => buildLaptopBase(mesh)],
    ['lid', () => buildLaptopLid(mesh)],
    ['book', () => buildBook(mesh, BOOK)],
    ['journal', () => buildBook(mesh, JOURNAL)],
    ['mug', () => buildMug(mesh, curves)],
    ['pen', () => buildPen(curves)],
    ['glasses', () => buildGlasses(mesh, curves)],
    ['lenses', () => buildLenses(mesh)],
  ]
  for (const [name, build] of parts) {
    build()
    mesh.finishGroup(name)
  }
  const { vertices, indices, groups } = mesh.finish()
  const { start, end } = groups.find(({ name }) => name === 'branches')!
  return { vertices, indices, groups, clusters: clusterTriangles(vertices, indices, start, end) }
}
