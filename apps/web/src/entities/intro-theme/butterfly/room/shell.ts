// Стены, доска, окна и лампы класса
import { MATERIAL, type Mesh } from './mesh'
import { BLUE, BLUE_TRIM, BRASS, IVORY } from './palette'

const { abs, cos, sin } = Math
const OAK_FLOOR = 0xe5b47c
const TRIM = 0xb7b5af
// Окна стоят через 2,5 м; через второе бабочка возвращается, через третье вылетает
const WINDOWS = [0, 2.5, 5, 7.5]
const OPEN_WINDOWS = [2.5, 5]

function addPanels({ box }: Mesh, panelZ: number) {
  for (let i = -3; i <= 3; i++) {
    for (const y of [0.21, 0.85]) box(i, y, panelZ, 0.82, 0.025, 0.048, BLUE_TRIM)
    for (const x of [-0.4, 0.4]) box(i + x, 0.53, panelZ, 0.025, 0.65, 0.048, BLUE_TRIM)
  }
}

function addWhiteboard({ box }: Mesh) {
  box(0, 2.1, 8.59, 3.92, 1.91, 0.1, 0x897d67)
  box(0, 2.1, 8.52, 3.87, 1.86, 0.05, 0xf2f5ee, MATERIAL.whiteboard)
  for (const s of [-1, 1]) {
    box(s * 1.94, 2.1, 8.486, 0.019, 1.889, 0.029, TRIM, MATERIAL.metal)
    box(0, 2.1 + s * 0.935, 8.486, 3.89, 0.02, 0.029, TRIM, MATERIAL.metal)
    for (const side of [-1, 1]) box(s * 1.932, 2.1 + side * 0.926, 8.47, 0.045, 0.045, 0.017, 0x666766, MATERIAL.metal)
  }
  box(0, 1.16, 8.44, 3.905, 0.022, 0.16, 0xb8b8b2, MATERIAL.metal)
  box(0, 1.17, 8.363, 3.91, 0.022, 0.014, 0xd7d3c9, MATERIAL.metal)
  for (const [x, cap] of [[-0.31, 0x2a4664], [-0.12, 0x982e33], [0.082, 0x293535]] as const) {
    box(x, 1.184, 8.41, 0.138, 0.021, 0.022, 0xf7f1e4)
    box(x + 0.051, 1.184, 8.41, 0.038, 0.023, 0.023, cap)
  }
  box(0.52, 1.19, 8.43, 0.157, 0.037, 0.062, 0x3e5360, MATERIAL.cloth)
}

function addWindowWall({ box, orb }: Mesh) {
  box(-3.64, 0.42, 3, 0.23, 0.84, 12, BLUE)
  box(-3.64, 3.95, 3, 0.23, 0.5, 12, IVORY)
  box(-3.52, 0.855, 3, 0.52, 0.085, 12, IVORY)
  box(-3.38, 0.805, 3, 0.21, 0.03, 12, 0xe6ded0)
  box(-3.46, 0.11, 3, 0.16, 0.13, 12, BLUE)
  for (let z = 0; z < 9; z += 1.25) {
    for (const y of [0.23, 0.7]) box(-3.5, y, z, 0.045, 0.026, 1.097, BLUE_TRIM)
    for (const s of [-1, 1]) box(-3.5, 0.465, z + s * 0.538, 0.045, 0.488, 0.025, BLUE_TRIM)
  }

  function sash(z: number, s: number) {
    const angle = OPEN_WINDOWS.includes(z) ? s * 1.32 : 0
    const cx = -3.52 + 0.47 * sin(abs(angle))
    const cz = z + s * (0.94 - 0.47 * cos(angle))
    for (const y of [0.94, 1.83, 2.77, 3.65]) box(cx, y, cz, 0.066, 0.059, 0.97, IVORY, MATERIAL.paint, angle)
    for (const j of [-1, 1]) box(cx - j * 0.45 * sin(angle), 2.3, cz + j * 0.45 * cos(angle), 0.075, 2.78, 0.07, IVORY)
    const hx = cx + 0.44 * sin(angle) * s
    const hz = cz - 0.44 * cos(angle) * s
    box(hx + 0.035 * cos(angle), 2.22, hz + 0.035 * sin(angle), 0.05, 0.14, 0.037, BRASS, MATERIAL.brass, angle)
    box(hx + 0.063 * cos(angle), 2.241, hz + 0.063 * sin(angle), 0.063, 0.033, 0.031, 0x94743e, MATERIAL.brass, angle)
    box(hx + 0.093 * cos(angle), 2.185, hz + 0.093 * sin(angle), 0.024, 0.136, 0.021, BRASS, MATERIAL.brass, angle)
    for (const y of [2.12, 2.25]) orb(hx + 0.093 * cos(angle), y, hz + 0.093 * sin(angle), 0.014, 0.016, 0.014, BRASS, MATERIAL.brass, 8)
    for (const y of [0.96, 3.63]) box(cx + 0.025 * cos(angle), y, cz + 0.025 * sin(angle), 0.039, 0.021, 0.88, 0xe8d8bc, MATERIAL.paint, angle)
  }

  for (const z of WINDOWS) {
    for (const s of [-1, 1]) {
      box(-3.59, 2.28, z + s * 1.16, 0.28, 2.9, 0.38, IVORY)
      box(-3.45, 2.28, z + s * 0.975, 0.12, 2.92, 0.1, 0xf2e5cf)
      box(-3.372, 2.29, z + s * 1.025, 0.054, 2.82, 0.036, IVORY)
      box(-3.4, 2.296, z + s * 1.099, 0.044, 2.8, 0.093, 0xede4d3)
      box(-3.372, 2.299, z + s * 1.16, 0.045, 2.809, 0.029, IVORY)
      sash(z, s)
    }
  }
}

export function addShell(mesh: Mesh) {
  const { box, quad, finishGroup } = mesh
  box(0, -0.06, 3, 7.5, 0.12, 12, OAK_FLOOR, MATERIAL.parquet)
  finishGroup()
  box(0, 4.21, 3, 7.6, 0.18, 12, IVORY)
  finishGroup()
  box(0, 2, -1.23, 7.6, 4.4, 0.22, 0xffefd6)
  box(-3.64, 2, -1.9, 0.26, 4.4, 1.81, IVORY)
  finishGroup()
  box(0, 2, 8.8, 7.6, 4.4, 0.2, 0xf7e5cd)
  finishGroup()
  box(3.7, 2, 3, 0.2, 4.5, 12, IVORY)
  finishGroup()
  for (const y of [0.09, 0.98, 1.04, 3.91, 3.98, 4.05]) {
    const color = y < 2 ? BLUE : IVORY
    box(0, y, 8.61, 7.4, 0.055, 0.12, color)
    for (const s of [-1, 1]) {
      if (s === -1 && y < 2) continue
      box(s * 3.54, y, 3, 0.14, 0.055, 11.3, color)
    }
  }
  box(0, 0.5, 8.65, 7.4, 1, 0.1, BLUE)
  addPanels(mesh, 8.57)
  addWhiteboard(mesh)
  finishGroup()
  addWindowWall(mesh)
  finishGroup()
  quad([-16, 60, 35], [-16, 60, -10], [-16, -40, -10], [-16, -40, 35], IVORY, MATERIAL.city)
  quad([-16, 60, -10], [3, 60, -10], [3, -40, -10], [-16, -40, -10], IVORY, MATERIAL.city)
  finishGroup()
}

export function addPoster({ box, quad, finishGroup }: Mesh) {
  const z = 5.52
  box(3.548, 2.43, z, 0.083, 1.94, 3.04, 0x784c2c, MATERIAL.wood)
  box(3.494, 2.43, z, 0.034, 1.89, 2.99, BRASS, MATERIAL.brass)
  box(3.472, 2.43, z, 0.022, 1.83, 2.93, 0xfff0cc)
  box(3.455, 2.43, z, 0.018, 1.72, 2.82, BRASS, MATERIAL.brass)
  quad([3.44, 3.27, z + 1.39], [3.44, 3.27, z - 1.39], [3.44, 1.59, z - 1.39], [3.44, 1.59, z + 1.39], IVORY, MATERIAL.poster, 0.493, 0.493, 0.003, 0.504)
  finishGroup()
}

export function addBackPanels(mesh: Mesh) {
  const { box, finishGroup } = mesh
  for (const y of [0.09, 0.98, 1.04]) box(0, y, -1.03, 7.3, 0.055, 0.09, BLUE)
  box(0, 0.5, -1.064, 7.38, 0.999, 0.105, BLUE)
  addPanels(mesh, -0.985)
  finishGroup()
}

export function addLamps({ box, orb, finishGroup }: Mesh) {
  for (let z = 1; z < 9; z += 3.1) {
    box(0, 3.85, z, 0.014, 0.61, 0.014, BRASS)
    orb(0, 3.49, z, 0.345, 0.148, 0.345, IVORY, MATERIAL.lamp, 24)
    orb(0, 3.633, z, 0.051, 0.035, 0.051, BRASS)
  }
  finishGroup()
}
