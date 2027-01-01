import { describe, expect, it } from 'vitest'
import { isWeakRenderer } from './weakGraphics'

describe('слабые видеокарты телефонов', () => {
  it.each([
    'ANGLE (Qualcomm, Adreno (TM) 610, OpenGL ES 3.2)',
    'Adreno (TM) 506',
    'ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2)',
    'Mali-T830',
    'PowerVR Rogue GE8320',
  ])('%s — слабая', (name) => expect(isWeakRenderer(name)).toBe(true))

  it.each([
    'ANGLE (ARM, Mali-G615 MC2, OpenGL ES 3.2)',
    'ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)',
    'Adreno (TM) 642L',
    'Mali-T760, or similar',
    'Adreno (TM) 540, or similar',
    'Apple GPU',
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  ])('%s — нет', (name) => expect(isWeakRenderer(name)).toBe(false))
})
