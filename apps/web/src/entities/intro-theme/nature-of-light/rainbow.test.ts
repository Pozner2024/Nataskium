import { describe, expect, it } from 'vitest'
import { rainbowOpacity, rainbowPose, swing } from './rainbow'

const SIZES: [number, number][] = [[375, 812], [768, 1024], [844, 390], [1366, 768], [1920, 1080]]
const place = (transform: string) => {
  const [, x, , angle] = /translate\((.+?)px, (.+?)px\).*rotate\((.+?)rad\)/.exec(transform)!
  return { x: Number(x), angle: Number(angle) }
}

describe('радуга «Природы света»', () => {
  it('поворот начинается там, где был, и заканчивается на другой стороне', () => {
    expect([swing(0, -1), swing(1, -1)]).toEqual([1, -1])
    expect([swing(0, 1), swing(1, 1)]).toEqual([-1, 1])
    // Второе нажатие посреди поворота
    const middle = swing(0.4, -1)
    expect(swing(0, 1, middle)).toBeCloseTo(middle)
    expect(swing(1, 1, middle)).toBe(1)
  })

  it.each(SIZES)('правое положение — зеркало левого (%i×%i)', (width, height) => {
    const left = rainbowPose(1, width, height)
    const right = rainbowPose(-1, width, height)
    expect(place(left.fan).x + place(right.fan).x).toBeCloseTo(width, 1)
    expect(place(left.fan).angle).toBeCloseTo(-place(right.fan).angle, 4)
    expect([left.fanOpacity, right.fanOpacity]).toEqual([1, 1])
    expect([left.beamOpacity, right.beamOpacity]).toEqual([0, 0])
  })

  it('посередине поворота цвета сходятся в вертикальный белый луч', () => {
    const pose = rainbowPose(0, 1366, 768)
    expect([pose.fanOpacity, pose.beamOpacity]).toEqual([0, 1])
    expect(Math.abs(place(pose.beam).angle)).toBe(0)
  })

  it('проступает к концу интро', () => {
    expect([rainbowOpacity(6.7), rainbowOpacity(7.5)]).toEqual([0, 1])
    expect(rainbowOpacity(7.1)).toBeCloseTo(0.5)
  })
})
