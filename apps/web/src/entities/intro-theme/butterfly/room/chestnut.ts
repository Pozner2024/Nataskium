// Ветки каштана во дворе, перед дальними домами
import type { Vector } from '../math'
import { MATERIAL } from './mesh'
import { add, along, LEAF_STEPS, type Plants, polar, unit } from './plants'

const { PI, abs, sin } = Math
const GREENS = [0x758132, 0x526324, 0x8c9737, 0x939d41, 0x596324, 0x40531c, 0x6c7f26]
const LEAF_WIDTHS = [0, 0.41, 0.82, 1, 0.89, 0.53, 0]

export function addChestnut({ finishGroup, between, pick, branch, veinedLeaf }: Plants) {
  function leaflet(base: Vector, heading: number, elevation: number, length: number, tone: number) {
    const axis = unit(polar(heading, elevation))
    const across = unit(polar(heading + PI * 0.5, between(-0.86, 0.8)))
    const width = between(0.153, 0.215) * length
    const arc = between(0.04, 0.137)
    veinedLeaf((i, side) => {
      const v = i / LEAF_STEPS
      const p = add(add(base, axis, v * length), across, side * width * LEAF_WIDTHS[i]!)
      p[1] += length * (arc * sin(v * PI) - 0.12 * v * v - 0.037 * abs(side) * LEAF_WIDTHS[i]!)
      return p
    }, tone, MATERIAL.chestnutLeaf)
  }

  function fan(base: Vector, heading: number, size: number, up: number) {
    const end = add(base, polar(heading, up), size * 0.69)
    branch(base, end, 0.0031, 0.0018, 0x657032, 4)
    for (let i = -2; i <= 2; i++) {
      const length = size * (1.12 - 0.13 * abs(i))
      leaflet(end, heading + 0.56 * i, between(-0.27, 0.53) + up * 0.37, length, pick(GREENS))
    }
  }

  function bough(base: Vector, heading: number, rise: number, reach: number) {
    const isLower = base[1] < 2
    const fork = add(base, polar(heading + 2.75, isLower ? -1.5 : 2), 0.826)
    const trunk = add(fork, polar(heading + 3.26, isLower ? -3.7 : 3.75), 1.53)
    branch(trunk, fork, 0.102, 0.069, 0x625139, 8)
    branch(fork, base, 0.069, 0.048, 0x654b36, 8)
    for (let i = 0; i < 9; i++) {
      const a = heading + 1.236 * (i % 2 ? 1 : -1) + 0.3 * sin(i)
      const root = along(fork, base, i * 0.123)
      const twig = add(root, polar(a, 0.36), between(0.269, 0.644))
      branch(root, twig, 0.013, 0.0035, 0x645035, 6)
      fan(twig, a, 0.18, 0.28)
      fan(along(root, twig, 0.6), a - 0.82, 0.169, 0.38)
    }
    const elbow = add(base, polar(heading, rise), reach * 0.47)
    const end = add(elbow, polar(heading + 0.14, rise + 0.22), reach * 0.53)
    branch(base, elbow, 0.048, 0.027, 0x655337, 9)
    branch(elbow, end, 0.029, 0.012, 0x7d6943, 6)
    for (let i = 0; i < 11; i++) {
      const a = heading + (i % 2 ? 1 : -1) * between(0.4, 1.43)
      const root = along(elbow, end, i * 0.1)
      const twig = add(root, polar(a, between(0.19, 1.03)), between(0.17, 0.55))
      branch(root, twig, 0.009, 0.0024, 0x726034, 5)
      for (let j = 0; j < 5; j++) {
        fan(along(root, twig, 0.29 + 0.17 * j), a + between(-1.6, 1.6), between(0.118, 0.22), between(-0.54, 0.79))
      }
    }
    finishGroup()
  }

  bough([-8.45, -0.66, 1.16], 0.32, 0.728, 2.25)
  bough([-9.7, 0.035, 3.8], -0.44, 0.49, 2.48)
  bough([-8.87, 4.32, 7.99], -1.10, -0.15, 2.44)
}
