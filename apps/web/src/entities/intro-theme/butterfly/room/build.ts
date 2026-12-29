// Порядок групп и вершин тот же, что в прототипе: сцена рисует их по номерам
import type { Vector } from '../math'
import { motion } from '../motion'
import { createBooks } from './books'
import { addChair } from './chair'
import { addChestnut } from './chestnut'
import { createDesks } from './desks'
import { addFacade, addSpread } from './facade'
import { addLibrary } from './library'
import { addLilac } from './lilac'
import { createMesh, MATERIAL, type Mesh, type Room } from './mesh'
import type { Models } from './models'
import { IVORY } from './palette'
import { createPlants } from './plants'
import { addBackPanels, addLamps, addPoster, addShell } from './shell'
import { addTree } from './tree'

type Books = ReturnType<typeof createBooks>
type Desks = ReturnType<typeof createDesks>

const { PI, cos, sin } = Math
const DESK_ROWS = 5
const DESK_STEP = 1.48
const DESK_TOP = 0.795
// Стопки снизу вверх. Парта с рисунком и книга, куда садится бабочка, свободны
const STACKS: Record<number, [bottom: number, top?: number]> = {
  3: [0, 3], 5: [2, 1], 7: [0], 9: [3], 10: [1], 12: [3, 0], 15: [2], 17: [1], 18: [0, 3],
}
const SKETCHBOOK_SLOTS = [6, 13, 19]
const DRAWING_STRIPS = 40

function addSeat(mesh: Mesh, { book, pencil, sketchbook }: Books, row: number, x: number, s: number) {
  const z = row * DESK_STEP
  const seat = x + s * 0.54
  const angle = 0.072 * sin(x * 11 + row * 3 + s * 3.7)
  const center = z - 0.548 + 0.024 * cos(row * 27 + s * 4)
  addChair(mesh, seat, center, angle, (row + (x > 0 ? 1 : 0) + s) % 3 === 0)
  const slot = row * 4 + (x > 0 ? 2 : 0) + (s > 0 ? 1 : 0)
  const bx = seat + 0.115 * sin(slot * 8.1) - (slot === 5 ? 0.115 : 0)
  const bz = z + 0.067 * cos(slot * 7.6)
  if (slot === 5) pencil(bx - 0.191, bz - 0.013, -0.37, 0x2a4551)
  if (slot === 13) pencil(bx + 0.246, bz, 0.085, 0xbf8037)
  if (SKETCHBOOK_SLOTS.includes(slot)) {
    sketchbook(bx, bz, angle * 2, slot)
    return
  }
  const stack = STACKS[slot]
  if (!stack) return
  const [bottom, top] = stack
  const thickness = 0.026 + 0.008 * cos(slot * 3.1)
  book(bx, DESK_TOP, bz, bottom, angle * 2, thickness, 1 + 0.067 * sin(slot))
  if (top === undefined) return
  const offset = 0.021 * sin(slot * 2.8)
  book(bx + offset, DESK_TOP + thickness, bz + 0.017 * cos(slot), top, angle + 13 * offset, 0.023, 0.86 + 0.052 * sin(slot * 3))
}

function addPupilDesks(mesh: Mesh, books: Books, { desk }: Desks) {
  for (let row = 0; row < DESK_ROWS; row++) {
    for (const x of [-1.59, 1.59]) {
      mesh.finishGroup()
      desk(x, row * DESK_STEP, row)
      for (const s of [-1, 1]) addSeat(mesh, books, row, x, s)
    }
  }
  mesh.finishGroup()
}

// Альбом с карандашным рисунком, из которого вылетает бабочка
function addDrawing({ quad, box, finishGroup }: Mesh, { book, pencil }: Books) {
  const leafWidth = 0.22
  const binding = motion.startX - leafWidth * 0.5
  for (const sign of [-1, 1]) {
    const page = (u: number, v: number): Vector => [binding + sign * leafWidth * u, 0.819 - 0.0016 * Math.exp(-u * 33), 0.156 * (1 - 2 * v)]
    for (let i = 0; i < DRAWING_STRIPS; i++) {
      const u = i / DRAWING_STRIPS
      const d = 1 / DRAWING_STRIPS
      quad(page(u, 0), page(u + d, 0), page(u + d, 1), page(u, 1), IVORY, MATERIAL.drawingPaper, d, 1, u, 0)
    }
  }
  finishGroup('paper')
  for (const sign of [-1, 1]) {
    box(binding + sign * leafWidth * 0.5, 0.808, 0, leafWidth - 0.003, 0.015, 0.313, 0xffe6bc, MATERIAL.pageEdge)
  }
  box(binding, 0.798, 0, 2 * leafWidth + 0.015, 0.006, 0.324, 0x3e4d60, MATERIAL.cloth)
  book(-0.69, DESK_TOP, -0.012, 2, -0.11, 0.037)
  book(-0.68, 0.832, -0.016, 0, 0.052, 0.022, 0.89)
  pencil(-1.87, 0.02, -0.21, 0x233d4b)
  finishGroup()
}

function addTeacherPlace(mesh: Mesh, { book }: Books, { teachersDesk }: Desks) {
  teachersDesk()
  addChair(mesh, -1.52, 8.084, PI - 0.18, true)
  book(-0.77, 0.8725, 7.44, 0, -0.08)
  book(-0.775, 0.9035, 7.44, 1, 0.14, 0.026, 0.92)
  mesh.finishGroup()
}

export function buildRoom(models: Models): Room {
  const mesh = createMesh()
  const books = createBooks(mesh, models)
  const desks = createDesks(mesh)
  addShell(mesh)
  addPupilDesks(mesh, books, desks)
  addDrawing(mesh, books)
  addTeacherPlace(mesh, books, desks)
  const plants = createPlants(mesh)
  addTree(plants)
  addLilac(plants)
  addChestnut(plants)
  addPoster(mesh)
  addLibrary(mesh, books.book)
  addBackPanels(mesh)
  addLamps(mesh)
  addFacade(mesh)
  addSpread(mesh)
  return mesh.finish()
}
