import { describe, expect, it } from 'vitest'
import type { Vector } from '../stage/mesh'
import { buildBlossom } from './geometry/build'
import { STRIDE } from './geometry/mesh'
import { motion } from './motion'
import { isInView } from './visibility'

const view = { eye: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1], lens: 0.5, aspect: 2 } satisfies Parameters<typeof isInView>[0]
const STEP_SECONDS = 0.7
const EVERY_CORNER = 97

describe('«Цветение»: куски веток в кадре', () => {
  it.each<[string, Vector, boolean]>([
    ['перед камерой', [0, 0, -10], true],
    ['за спиной', [0, 0, 10], false],
    ['сбоку за краем', [30, 0, -10], false],
    ['на краю', [11, 0, -10], true],
    ['выше кадра', [0, 20, -10], false],
  ])('%s', (_, center, expected) => {
    expect(isInView(view, center, 2)).toBe(expected)
  })

  it('кусок с видимым цветком не пропадает', () => {
    const { vertices, indices, clusters } = buildBlossom()
    const lost: string[] = []
    for (const aspect of [390 / 844, 0.75, 16 / 9]) {
      for (let t = 0; t < motion.stillFrom; t += STEP_SECONDS) {
        const pose = motion.frame(t, aspect)
        for (const { start, end, center, radius } of clusters) {
          if (isInView(pose, center, radius)) continue
          for (let i = start; i < end; i += EVERY_CORNER) {
            const offset = [0, 1, 2].map((axis) => vertices[indices[i]! * STRIDE + axis]! - pose.eye[axis]!)
            const along = (axis: Vector) => axis.reduce((sum, x, k) => sum + x * offset[k]!, 0)
            const depth = along(pose.forward)
            if (depth > 1 && Math.abs(along(pose.right)) < depth * pose.lens * aspect && Math.abs(along(pose.up)) < depth * pose.lens) lost.push(`${aspect} ${t}`)
          }
        }
      }
    }
    expect(lost).toEqual([])
  })
})
