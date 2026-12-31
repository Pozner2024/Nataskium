import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const folder = mkdtempSync(resolve(tmpdir(), 'nataskium-chalk-'))
const output = resolve(process.argv[2] ?? 'apps/web/src/entities/intro-theme/chalkboard')
const SIDES = 48
const LENGTH = 8.3
const NORMAL = 32767
const UNIT = 10
const rings = [
  [0.23, 0], [0.56, 0], [0.79, 0.02], [0.95, 0.12], [1, 0.28], [1, 0.54],
  [1, 0.86], [0.997, 0.971], [0.975, 0.993], [0.87, 1], [0.55, 1], [0.27, 1],
]
const { sin, cos, exp } = Math
let input = 'o Chalk\n'
let seed = 449
function noise() {
  seed = Math.imul(1664525, seed) + 1013904223 | 0
  return (seed >>> 0) / 4294967296 - 0.5
}

function chip(a, center, width) {
  return exp((cos(a - center) - 1) / (width * width))
}

for (const [radius, t] of rings) {
  for (let i = 0; i < SIDES; i++) {
    const a = i * 2 * Math.PI / SIDES
    const broken = chip(a, 0.5, 0.23) + 0.6 * chip(a, 3.8, 0.28) + 0.4 * chip(a, 5.7, 0.15)
    const chipped = 0.17 * chip(a, 2.4, 0.28) + 0.2 * chip(a, 5.3, 0.12)
    const grain = 0.013 * noise() + 0.009 * sin(7 * a + t) + 0.009 * sin(2 * a)
    const r = radius * (1 + grain - broken * 0.12 * t ** 28 - chipped * (1 - t) ** 13)
    const x = r * cos(a)
    const y = r * sin(a)
    // Рабочий торец сточен о плоскость. Излом на свободном конце несимметричен.
    const tip = 1 - y * 0.92 + 0.02 * noise()
    const cut = Math.max(0, radius - 0.55) ** 2
    const heel = LENGTH + x * 0.18 + y * 0.08 + 0.034 * sin(5 * x + 7 * y) - broken * cut * 1.65 + 0.15 * noise() * cut
    input += 'v ' + [x, y, tip * (1 - t) + heel * t].join(' ') + '\n'
  }
}

const ring = j => Array.from({ length: SIDES }, (_, i) => j * SIDES + i + 1)
input += 'f ' + ring(0).reverse().join(' ') + '\n'
for (let j = 0; j < rings.length - 1; j++) {
  for (const [i, a] of ring(j).entries()) {
    const b = j * SIDES + (i + 1) % SIDES + 1
    input += 'f ' + [a, b, b + SIDES, a + SIDES].join(' ') + '\n'
  }
}
input += 'f ' + ring(rings.length - 1).join(' ') + '\n'
writeFileSync(resolve(folder, 'chalk.obj'), input)

const file = name => JSON.stringify(resolve(folder, name))
const operations = [
  'wm.read_factory_settings(use_empty=True)',
  'wm.obj_import(filepath=' + file('chalk.obj') + ')',
  'object.mode_set(mode="EDIT")', 'mesh.select_all(action="SELECT")',
  'mesh.normals_make_consistent(inside=False)',
  'mesh.select_all(action="DESELECT")',
  'mesh.edges_select_sharp(sharpness=0.9)',
  'mesh.bevel(offset=0.024,segments=1,affect="EDGES",clamp_overlap=True)',
  'object.mode_set(mode="OBJECT")',
  'object.shade_smooth_by_angle(angle=0.58)',
  'wm.save_as_mainfile(filepath=' + file('chalk.blend') + ')',
  'wm.obj_export(filepath=' + file('final.obj') + ',export_triangulated_mesh=True,export_materials=False,export_uv=False,export_normals=True)',
]
execFileSync('blender', ['-b', '--factory-startup', '--python-exit-code', '1',
  ...operations.flatMap(op => ['--python-expr', 'import bpy; bpy.ops.' + op])], { stdio: 'inherit' })

const positions = []
const normals = []
const vertices = []
const indices = []
const pairs = new Map()
for (const line of readFileSync(resolve(folder, 'final.obj'), 'utf8').split('\n')) {
  const [key, ...fields] = line.split(' ')
  if (key === 'v') positions.push(fields.map(v => Math.round(Number(v) * NORMAL / UNIT)))
  if (key === 'vn') normals.push(fields.map(v => Math.round(Number(v) * NORMAL)))
  if (key !== 'f') continue
  for (const pair of fields) {
    if (!pairs.has(pair)) {
      const [v, n] = pair.split('//').map(Number)
      pairs.set(pair, pairs.size)
      vertices.push(...positions[v - 1], ...normals[n - 1])
    }
    indices.push(pairs.get(pair))
  }
}
if (!vertices.length || indices.length % 3 || !vertices.every(Number.isFinite) || pairs.size > NORMAL) throw Error('Invalid chalk mesh')
writeFileSync(resolve(output, 'chalk.bin'), new Int16Array([pairs.size, ...vertices, ...indices]))
console.log(folder, pairs.size, 'vertices', indices.length / 3, 'triangles')
