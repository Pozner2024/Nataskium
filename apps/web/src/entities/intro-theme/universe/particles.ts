import { randomStream, TAU } from './optics'

const NUCLEONS = 16
const MOLECULES = 280
const CLOUD_POINTS = 5600
const BOND_ANGLE = 104.5 * Math.PI / 180
const BOND_LENGTH = 1.71
const STRIDE = 8

// Два vec4 на экземпляр: центр молекулы и тип, смещение и радиус.
export function uploadParticles(gl: WebGL2RenderingContext, compact: boolean) {
  const rand = randomStream(68)
  const data = [0, 0, 0, 0, 0, 0, 0, 1]
  for (let i = 0; i < NUCLEONS; i++) {
    const z = (i + 0.5) * 2 / NUCLEONS - 1
    const radius = Math.sqrt(1 - z * z)
    const angle = i * 2.4
    data.push(0, 0, 0, 1, radius * Math.cos(angle), radius * Math.sin(angle), z, 0.46)
  }
  const dx = BOND_LENGTH * Math.sin(BOND_ANGLE / 2)
  const dy = -BOND_LENGTH * Math.cos(BOND_ANGLE / 2)
  for (let i = 0; i < MOLECULES; i++) {
    const p = i ? [(rand() - 0.5) * 41, (rand() - 0.5) * 41, (rand() - 0.5) * 34] : [0, 0, 0]
    if (i && Math.hypot(...p) < 4) continue
    const angle = i ? rand() * TAU : 0
    const tilt = i ? rand() * 2.2 - 1.1 : 0
    data.push(...p, 2, 0, 0, 0, 1)
    for (const x of [-dx, dx]) {
      const y = dy * Math.cos(angle) + x * Math.sin(angle)
      data.push(...p, 3, x * Math.cos(angle) - dy * Math.sin(angle), y * Math.cos(tilt), y * Math.sin(tilt), 0.56)
    }
  }
  const count = compact ? CLOUD_POINTS / 2 : CLOUD_POINTS
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1
    const a = rand() * TAU
    const r = -Math.log(1 - rand()) * 0.38
    const b = r * Math.sqrt(1 - z * z)
    data.push(0, 0, 0, 4, b * Math.sin(a), b * Math.cos(a), r * z, 0.005 + rand() * 0.012)
  }
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16)
    gl.vertexAttribDivisor(i, 1)
  }
  return data.length / STRIDE
}
