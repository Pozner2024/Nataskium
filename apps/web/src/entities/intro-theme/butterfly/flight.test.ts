import { expect, it, vi } from 'vitest'
import type { Art } from './art'
import { createFlight, FULL_REVEAL } from './flight'
import { motion } from './motion'
import type { Room } from './room'

const MOMENTS = [2.9, 5, 8, 12, motion.duration]
const INDEX_BYTES = 4
const EVERYWHERE = { lo: [-50, -50, -50], hi: [50, 50, 50] }
const box = (x: number) => ({ lo: [x, 0, 0], hi: [x + 1, 1, 1] })
const room: Room = {
  vertices: new Float32Array(9),
  indices: new Uint32Array(24),
  groups: [
    { ...box(2), kind: 'solid', start: 0, end: 3 },
    { ...EVERYWHERE, kind: 'solid', start: 3, end: 9 },
    { ...box(-2), kind: 'solid', start: 9, end: 12 },
    { ...EVERYWHERE, kind: 'flowers', start: 12, end: 15 },
    { ...EVERYWHERE, kind: 'glass', start: 15, end: 18 },
    { lo: [-1.4, 0.81, -0.2], hi: [-0.9, 0.82, 0.2], kind: 'paper', start: 18, end: 24 },
  ],
}

// Диапазоны индексов в том порядке, в каком их получает видеокарта
function drawnRanges(hasMultiDraw: boolean) {
  let ranges: [number, number][] = []
  const multiDraw = vi.fn((_mode, counts: Int32Array, _from, _type, offsets: Int32Array, _first, size: number) => {
    for (let i = 0; i < size; i++) ranges.push([offsets[i]! / INDEX_BYTES, counts[i]!])
  })
  const own: Record<string, unknown> = {
    drawElements: (_mode: string, count: number, _type: string, offset: number) => ranges.push([offset / INDEX_BYTES, count]),
    getExtension: (name: string) => hasMultiDraw && name === 'WEBGL_multi_draw' ? { multiDrawElementsWEBGL: multiDraw } : null,
    getInternalformatParameter: () => [4],
    getProgramParameter: () => true,
    checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
  }
  const gl = new Proxy(own, { get: (it, name: string) => it[name] ?? (/^[A-Z\d_]+$/.test(name) ? name : () => ({})) })
  const flight = createFlight(gl as unknown as WebGL2RenderingContext, room, {} as Art, true)
  const frames = MOMENTS.map((playbackTime) => {
    ranges = []
    flight.render({ time: motion.sourceTime(playbackTime), playbackTime, width: 390, height: 844, reveal: FULL_REVEAL })
    return ranges
  })
  return { frames, multiDraw }
}

it('с WEBGL_multi_draw и без него рисуются те же части в том же порядке', () => {
  const [together, oneByOne] = [drawnRanges(true), drawnRanges(false)]
  expect(together.multiDraw).toHaveBeenCalled()
  expect(oneByOne.multiDraw).not.toHaveBeenCalled()
  expect(Math.max(...oneByOne.frames.map((ranges) => ranges.length))).toBeGreaterThan(4)
  expect(together.frames).toEqual(oneByOne.frames)
})
