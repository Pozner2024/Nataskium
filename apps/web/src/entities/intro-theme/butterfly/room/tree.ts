// Дерево в глиняном горшке у доски
import { TAU, type Vector } from '../math'
import { addCeramic } from './ceramic'
import { MATERIAL } from './mesh'
import { add, along, type Plants, polar } from './plants'

const { cos, sin } = Math
const X = 2.19
const Z = 7.68
const STONES = [0x47361e, 0x89724b, 0x685133, 0x5c5229]
const BARK = [0x715338, 0x805e40, 0x684d34, 0x886b49]
const SAGE = [0x647537, 0x7d8945, 0x69763a, 0x57672b, 0x98a355, 0x859e53, 0x879149]
const DARK = [0x414f22, 0x475323, 0x6a752d, 0x52632b, 0x727d36]

const SAUCER = [
  [0.17, 0.002], [0.20, 0.005], [0.218, 0.014], [0.226, 0.035], [0.237, 0.059], [0.239, 0.069],
  [0.236, 0.081], [0.226, 0.081], [0.215, 0.065], [0.203, 0.048], [0, 0.048],
] as const
const POT = [
  [0.174, 0.047], [0.191, 0.053], [0.197, 0.072], [0.197, 0.082], [0.206, 0.089], [0.239, 0.156], [0.266, 0.24], [0.277, 0.327],
  [0.273, 0.405], [0.257, 0.461], [0.253, 0.471], [0.254, 0.479], [0.251, 0.485], [0.247, 0.49], [0.247, 0.504], [0.252, 0.515],
  [0.267, 0.522], [0.272, 0.536], [0.27, 0.553], [0.261, 0.56], [0.245, 0.561], [0.236, 0.55], [0.234, 0.535], [0.234, 0.472],
] as const
const SOIL = [[0.238, 0.495], [0.155, 0.504], [0.067, 0.509], [0, 0.51]] as const
// Ствол: смещение от середины горшка, высота и толщина
const SPINE = [
  [0, 0.49, 0, 0.052], [-0.021, 0.64, 0.016, 0.042], [-0.013, 0.84, 0.026, 0.034], [0.027, 1.08, -0.027, 0.030], [0.018, 1.30, -0.024, 0.026],
  [-0.062, 1.49, 0.008, 0.021], [-0.064, 1.73, 0.053, 0.015], [-0.018, 1.91, 0.039, 0.013], [0.057, 2.1, 0.021, 0.008], [0.088, 2.34, 0.04, 0.004],
] as const

export function addTree(plants: Plants) {
  const { quad, finishGroup, random, between, pick, branch, blade } = plants
  const joint = (i: number): Vector => [SPINE[i]![0] + X, SPINE[i]![1], SPINE[i]![2] + Z]

  function pebbles() {
    for (let i = 0; i < 92; i++) {
      const a = TAU * random()
      const r = between(0.045, 0.222)
      const size = between(0.004, 0.023)
      const center: Vector = [X + r * cos(a), 0.508 - r * 0.041, Z + r * sin(a)]
      const corner = (j: number) => add(center, polar(a + j * 1.57, between(-0.25, 0.25)), size)
      quad(corner(0), corner(1), corner(2), corner(3), pick(STONES), MATERIAL.bark)
    }
  }

  function shoot(start: Vector, heading: number, reach: number, rise: number, isBright: boolean) {
    const mid = add(start, polar(heading, rise), reach * 0.51)
    const tip = add(mid, polar(heading + between(-0.24, 0.24), rise + 0.25), reach * 0.49)
    branch(start, mid, 0.0028, 0.0018, 0x706b3a, 4)
    branch(mid, tip, 0.0019, 0.0007, 0x737542, 4)
    for (let j = 0; j < 6; j++) {
      const f = 0.17 + j * 0.154
      const root = f < 0.5 ? along(start, mid, 2 * f) : along(mid, tip, 2 * f - 1)
      for (const sign of [-1, 1]) {
        const theta = heading + sign * between(0.25, 1.79)
        const size = between(0.068, 0.135) * (1 - 0.028 * j)
        blade(root, theta, between(-0.67, 1.25) + j * 0.045, size, size * between(0.095, 0.157), pick(isBright ? SAGE : DARK))
      }
    }
    blade(tip, heading, rise + 0.9, 0.069, 0.009, pick(SAGE))
  }

  function bough(i: number) {
    const jointIndex = 3 + Math.floor(i * 0.36)
    const start = along(joint(jointIndex), joint(jointIndex + 1), 0.16 + (i % 3) * 0.33)
    const a = i * 2.4 + 0.31
    const span = between(0.29, 0.57) * (i > 12 ? 0.72 : 1)
    const rise = between(0.2, 0.48)
    const elbow = add(start, polar(a), span * 0.54)
    elbow[1] += rise * 0.36
    const end = add(elbow, polar(a + between(-0.43, 0.43)), span * 0.46)
    end[1] += rise * 0.64
    const bend = along(start, elbow, 0.48)
    bend[1] -= between(0.009, 0.051)
    bend[0] += between(-0.032, 0.037)
    branch(start, bend, 0.013, 0.011, pick(BARK))
    branch(bend, elbow, 0.011, 0.008, pick(BARK))
    branch(elbow, end, 0.008, 0.004, pick(BARK))
    const infill = add(bend, polar(a - 0.85, 1.21), 0.122)
    branch(bend, infill, 0.006, 0.003, pick(BARK))
    shoot(infill, a - 1.42, 0.156, between(0.3, 1.35), false)
    shoot(infill, a + 0.21, 0.133, 0.81, true)
    for (let j = 0; j < 4; j++) {
      const angle = a + between(0.43, 1.12) * (j % 2 ? 1 : -1)
      const root = along(elbow, end, j / 3)
      const twig = add(root, polar(angle, between(0.19, 1.5)), between(0.093, 0.183))
      branch(root, twig, 0.0046, 0.002, pick(BARK), 4)
      shoot(twig, angle, between(0.123, 0.203), between(-0.15, 1.42), twig[1] > 2.1 || twig[0] < X)
      shoot(along(twig, root, 0.35), angle + between(-1.5, 1.5), between(0.09, 0.17), between(-0.36, 1.28), random() < 0.33)
    }
    shoot(end, a, 0.17, 0.68, true)
    shoot(elbow, a + 1.6, 0.15, 1.35, false)
  }

  addCeramic(plants, X, Z, SAUCER, 0xbd9870)
  addCeramic(plants, X, Z, POT, 0xcab497)
  addCeramic(plants, X, Z, SOIL, 0x59422b, MATERIAL.bark, 28)
  pebbles()
  finishGroup()
  for (let i = 1; i < SPINE.length; i++) branch(joint(i - 1), joint(i), SPINE[i - 1]![3], SPINE[i]![3], 0x72583e, 12)
  for (let i = 0; i < 6; i++) branch(joint(1), add(joint(0), polar(i * 2.4), 0.088), 0.021, 0.009, 0x74593b)
  for (let i = 0; i < 17; i++) {
    bough(i)
    if (i % 4 === 3) finishGroup()
  }
  finishGroup()
}
