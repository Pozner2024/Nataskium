// Книга в любой момент раскрытия: блок страниц, отдельные листы, доски переплёта и корешок
import type { Vector } from '../stage/mesh'
import { motion } from './motion'
import { addSheet, createSheets, MATERIAL, type Sheets } from './sheet'
import { clamp, cross, mix, smooth } from './vector'

type Point = [number, number]
type Curve = Point[]
type Spine = { openness: number; x: number; direction: Point; board: number; bulge: number }
export type Side = 'left' | 'right'

const WIDTH = 2.28
const HALF_HEIGHT = 1.615
const HALF_BLOCK = 0.34
const BOARD = { thickness: 0.09, width: 2.35, halfHeight: 1.685, bevel: 0.03 }
const LEAVES = 7
const LAYERS = 9
const STEPS = 34
const SPINE_STEPS = 16
const CLOTH_THICKNESS = 0.035
// Номер ткани в шейдере: на обложке и корешке есть тиснение
const STAMP = { none: 0, cover: 1, spine: 2 }
const { PI, sin, cos, max, min, sqrt } = Math

function swing(x: number) {
  const t = clamp(x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

// Точки листа чаще у корешка: там он изгибается сильнее
const along = Array.from({ length: STEPS + 1 }, (_, i) => WIDTH * (i / STEPS) ** 1.45)
const angles = settledAngles()

// Раскрытый лист круто выходит из корешка и полого спускается к краю. Крутизна спуска — чтобы край лёг на доску
function settledAngles(): number[] {
  const slope = (s: number, fall: number) => 1.34 * Math.exp(-((s / 0.47) ** 1.7)) - fall * smooth(0.25, 1, s) * (1 - 0.6 * smooth(1.4, WIDTH, s))
  const slopes = (fall: number) => along.slice(1).map((s, i) => slope((s + along[i]!) / 2, fall))
  const height = (fall: number) => slopes(fall).reduce((sum, angle, i) => sum + sin(angle) * (along[i + 1]! - along[i]!), 0)
  let [low, high] = [0, 1]
  for (let k = 0; k < 40; k++) {
    const middle = (low + high) / 2
    if (height(middle) > HALF_BLOCK) low = middle
    else high = middle
  }
  return slopes(low)
}

export function spineAt(seconds: number): Spine {
  const openness = swing((seconds - motion.book.from) / motion.book.cover)
  const angle = (PI / 2) * (1 + openness)
  return { openness, x: HALF_BLOCK * openness, direction: [cos(angle), sin(angle)], board: PI * openness, bulge: 0.11 * (1 - openness) }
}

// Место листа в корешке: q от нижнего к верхнему
function anchor({ openness, x, direction: [dx, dz], bulge }: Spine, q: number): Point {
  // Раскрытый блок чуть собирается к середине, иначе обрез выходит слишком скошенным
  const reach = 2 * HALF_BLOCK * (0.5 + (q - 0.5) * (1 - 0.3 * openness))
  const round = bulge * 0.7 * sin(PI * q)
  return [x + dx * reach - dz * round, BOARD.thickness / 2 + dz * reach + dx * round]
}

// Считается на каждом кадре раскрытия для десятков листов, поэтому каждый угол — один раз
function trace([x, z]: Point, angleAt: (i: number) => number, liftAt?: (i: number) => number): Curve {
  const points: Point[] = []
  let angle = angleAt(0)
  let before = angle
  for (let i = 0; i <= STEPS; i++) {
    if (i > 0 && i < STEPS) angle = angleAt(i)
    const middle = (angle + before) / 2
    const lift = liftAt ? liftAt(i) : 0
    points.push(lift ? [x - sin(middle) * lift, z + cos(middle) * lift] : [x, z])
    before = angle
    if (i === STEPS) break
    const step = along[i + 1]! - along[i]!
    x += cos(angle) * step
    z += sin(angle) * step
  }
  return points
}

const settling = (seconds: number) => swing((seconds - motion.book.from - 0.05) / (motion.book.cover + 0.2))
// Край листа отстаёт от корешка на curl секунд
const turning = (seconds: number, i: number, lag: number, length: number, curl: number) =>
  swing((seconds - motion.book.from - lag - (curl * along[i]!) / WIDTH) / length)

function rightPage(spine: Spine, seconds: number, layer: number) {
  const settled = settling(seconds)
  return trace(anchor(spine, layer / 2), (i) => settled * layer * angles[i]!)
}

function leftPage(spine: Spine, seconds: number, layer: number) {
  const settled = settling(seconds)
  return trace(anchor(spine, 1 - layer / 2), (i) => {
    const turned = layer === 0 ? spine.openness : turning(seconds, i, 0.035 * layer, motion.book.cover, 0.05 * layer)
    return mix(settled * angles[i]!, PI - layer * angles[i]!, turned)
  })
}

function looseLeaf(spine: Spine, seconds: number, k: number, y: number): Curve {
  const lag = motion.book.leafLag + motion.book.leafStep * k + 0.035 * (y + 1) * sin(k * 2.1 + 1)
  const curl = 0.16 + 0.03 * sin(k * 1.7)
  const settled = settling(seconds)
  const turned = along.map((_, i) => turning(seconds, i, lag, motion.book.leaf, curl))
  // Воздух под листом: в полёте он выгибается
  const angleAt = (i: number) => {
    const q = turned[i]!
    return mix(settled * angles[i]!, PI - angles[i]!, q) + 0.28 * sin(PI * q) * sin((PI * along[i]!) / WIDTH)
  }
  return trace(anchor(spine, 0.5), angleAt, (i) => mix(LEAVES - k, -(k + 1), turned[i]!) * 0.0035)
}

const FIVE = [-1, -0.5, 0, 0.5, 1]
const extrude = (curve: Curve, heights: number[]) => heights.map((y) => curve.map(([x, z]): Vector => [x, y, z]))

function addBlock(book: Sheets, page: (layer: number) => Curve) {
  const curves = Array.from({ length: LAYERS + 1 }, (_, k) => page(k / LAYERS))
  addSheet(book, extrude(curves[LAYERS]!, [-HALF_HEIGHT, 0, HALF_HEIGHT]), (i, j) => [along[i]! / WIDTH, j / 2], MATERIAL.page)
  for (const y of [-HALF_HEIGHT, HALF_HEIGHT]) {
    addSheet(book, curves.map((curve) => extrude(curve, [y])[0]!), (i, j) => [along[i]!, j / LAYERS], MATERIAL.edge, (i) => along[i]!)
  }
  const outer = curves.map((curve) => FIVE.map((y): Vector => [curve[STEPS]![0], y * HALF_HEIGHT, curve[STEPS]![1]]))
  addSheet(book, outer, (i, j) => [i * 0.8 + 7, j / LAYERS], MATERIAL.edge, () => WIDTH)
}

// Доска переплёта: скруглённая кромка, ткань снаружи, форзац внутри
function addBoard(book: Sheets, [x, z]: Point, angle: number, outside: 1 | -1, stamp: number) {
  const { thickness, width, halfHeight, bevel: r } = BOARD
  const h = thickness / 2
  const at = (along: number, y: number, over: number): Vector => [x + along * cos(angle) - over * sin(angle), y, z + along * sin(angle) + over * cos(angle)]
  for (const side of [1, -1] as const) {
    const isCloth = side === outside
    const rows = [-halfHeight + r, halfHeight - r].map((y) => [r, width - r].map((s) => at(s, y, h * side)))
    addSheet(book, rows, (i, j) => [i, j], isCloth ? MATERIAL.cloth : MATERIAL.endpaper, () => (isCloth ? stamp : STAMP.none))
  }
  const profile = [[r, h], [r * 0.3, h - r * 0.3], [0, h - r], [0, -h + r], [r * 0.3, -h + r * 0.3], [r, -h]] as const
  const addRim = (from: number, to: number, place: (q: number, inset: number, over: number) => Vector) =>
    addSheet(book, profile.map(([inset, over]) => [from, to].map((q) => place(q, inset, over))), (i, j) => [i * (to - from), j * 0.02], MATERIAL.cloth)
  addRim(-halfHeight, halfHeight, (q, inset, over) => at(width - inset, q, over))
  addRim(-halfHeight, halfHeight, (q, inset, over) => at(inset, q, over))
  addRim(0, width, (q, inset, over) => at(q, halfHeight - inset, over))
  addRim(0, width, (q, inset, over) => at(q, -halfHeight + inset, over))
}

// Ткань от доски до доски: у закрытой книги корешок округлый
function addSpine(book: Sheets, { openness, x, direction: [dx, dz], board, bulge }: Spine, [topX, topZ]: Point) {
  const h = BOARD.thickness / 2
  const from = [x + 0.01, -h + 0.004] as const
  const to = [topX - sin(board) * h + 0.01 * cos(board), topZ + cos(board) * h + 0.004 * openness] as const
  const cloth = (inset: number) => [-1, 0, 1].map((side) => Array.from({ length: SPINE_STEPS + 1 }, (_, i): Vector => {
    const q = i / SPINE_STEPS
    const round = (bulge + 0.02) * sin(PI * q) ** 0.75 - inset
    return [mix(from[0], to[0], q) - dz * round, side * BOARD.halfHeight * (1 - inset * 0.2), max(-h + 0.003, mix(from[1], to[1], q) + dx * round)]
  }))
  addSheet(book, cloth(0), (i, j) => [i / SPINE_STEPS, j / 2], MATERIAL.cloth, () => STAMP.spine)
  addSheet(book, cloth(CLOTH_THICKNESS), (i, j) => [(i / SPINE_STEPS) * 0.7, j], MATERIAL.cloth)
}

export const hasLooseLeaves = (seconds: number) => seconds > motion.book.from

// previous — та же книга в прошлом кадре: между появлениями листов в ней хватает новых мест и нормалей
export function buildBook(seconds: number, previous?: Sheets): Sheets {
  const book = createSheets(previous)
  const spine = spineAt(seconds)
  addBlock(book, (layer) => (layer === 1 ? pageCurve('right', 0, seconds) : rightPage(spine, seconds, layer)))
  addBlock(book, (layer) => leftPage(spine, seconds, layer))
  if (hasLooseLeaves(seconds)) {
    for (let k = 0; k < LEAVES; k++) {
      const isPrinted = k === LEAVES - 1
      const rows = FIVE.map((y, row) => extrude(isPrinted ? pageCurve('left', row, seconds) : looseLeaf(spine, seconds, k, y), [y * HALF_HEIGHT])[0]!)
      addSheet(book, rows, (i, j) => [along[i]! / WIDTH, j / 4], MATERIAL.page, () => 1)
    }
  }
  addBoard(book, [spine.x - 0.012, 0], 0, -1, STAMP.none)
  const h = BOARD.thickness / 2
  const top: Point = [spine.x + spine.direction[0] * 2 * HALF_BLOCK - sin(spine.board) * h, h + spine.direction[1] * 2 * HALF_BLOCK + cos(spine.board) * h]
  addBoard(book, top, spine.board, 1, STAMP.cover)
  addSpine(book, spine, top)
  return book
}

// Для книги и сотни букв на странице нужны одни и те же несколько линий листа
let known = { seconds: -1, curves: new Map<string, Curve>() }
function pageCurve(side: Side, row: number, seconds: number): Curve {
  if (known.seconds !== seconds) known = { seconds, curves: new Map() }
  const key = side + row
  const ready = known.curves.get(key)
  if (ready) return ready
  const spine = spineAt(seconds)
  const curve = side === 'left' ? looseLeaf(spine, seconds, LEAVES - 1, FIVE[row]!) : rightPage(spine, seconds, 1)
  known.curves.set(key, curve)
  return curve
}

function pagePoint(side: Side, distance: number, y: number, seconds: number): { place: Vector; line: Vector } {
  const height = (y / HALF_HEIGHT + 1) * 2
  const row = min(3, Math.floor(height))
  const [below, above] = (side === 'left' ? [row, row + 1] : [0, 0]).map((j) => pageCurve(side, j, seconds))
  const at = (k: number): Point => [mix(below![k]![0], above![k]![0], height - row), mix(below![k]![1], above![k]![1], height - row)]
  let i = 1
  while (i < STEPS && along[i]! < distance) i++
  const [a, b] = [at(i - 1), at(i)]
  const q = (distance - along[i - 1]!) / (along[i]! - along[i - 1]!)
  const length = sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)
  // Строка левой страницы идёт к корешку, правой — от него
  const way = side === 'left' ? 1 : -1
  return { place: [mix(a[0], b[0], q), y, mix(a[1], b[1], q)], line: [(way * (a[0] - b[0])) / length, 0, (way * (a[1] - b[1])) / length] }
}

// Место на странице: точка, направление строки, верх буквы и нормаль. distance — от корешка
export function onPage(side: Side, distance: number, y: number, seconds: number) {
  const { place, line } = pagePoint(side, distance, y, seconds)
  const above = pagePoint(side, distance, y + 0.1, seconds).place
  // Лист в полёте скручен: верх буквы лежит по его настоящему наклону
  const [dx, dy, dz] = [above[0] - place[0], above[1] - place[1], above[2] - place[2]]
  const k = dx * line[0] + dz * line[2]
  const raw: Vector = [dx - line[0] * k, dy, dz - line[2] * k]
  const length = sqrt(raw[0] ** 2 + raw[1] ** 2 + raw[2] ** 2)
  const up: Vector = [raw[0] / length, raw[1] / length, raw[2] / length]
  return { place, line, up, normal: cross(line, up) }
}
