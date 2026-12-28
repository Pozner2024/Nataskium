// Перевод яркости сцены в цвет экрана: кривая AgX, с которой сделан исходный рендер
const LOG_FROM = -12.47393
const LOG_TO = 4.026069
// Вид Medium High Contrast: чуть круче кривая вокруг средней яркости
const CONTRAST = 1.3
const PIVOT = 0.712
const SATURATION = 1.147

function curve(x: number): number {
  const x2 = x * x
  const x4 = x2 * x2
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
}

function compress(value: number): number {
  const log = (Math.log2(Math.max(1e-10, value)) - LOG_FROM) / (LOG_TO - LOG_FROM)
  const steep = PIVOT + (log - PIVOT) * CONTRAST
  return curve(Math.min(1, Math.max(0, steep)))
}

const encode = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255)

export function toDisplay(red: number, green: number, blue: number, out: Uint8Array, at: number) {
  const r = compress(0.842479062253094 * red + 0.0784335999999992 * green + 0.0792237451477643 * blue)
  const g = compress(0.0423282422610123 * red + 0.878468636469772 * green + 0.0791661274605434 * blue)
  const b = compress(0.0423756549057051 * red + 0.0784336 * green + 0.879142973793104 * blue)
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const sr = luma + (r - luma) * SATURATION, sg = luma + (g - luma) * SATURATION, sb = luma + (b - luma) * SATURATION
  out[at] = encode(1.19687900512017 * sr - 0.0980208811401368 * sg - 0.0990297440797205 * sb)
  out[at + 1] = encode(-0.0528968517574562 * sr + 1.15190312990417 * sg - 0.0989611768448433 * sb)
  out[at + 2] = encode(-0.0529716355144438 * sr - 0.0980434501171241 * sg + 1.15107367264116 * sb)
}

export const TONE_GLSL = `
vec3 display(vec3 c) {
  c = mat3(0.842479, 0.042328, 0.042376, 0.078434, 0.878469, 0.078434, 0.079224, 0.079166, 0.879143) * c;
  c = (log2(max(c, vec3(1e-10))) + 12.47393) / 16.5;
  c = clamp(${PIVOT} + (c - ${PIVOT}) * float(${CONTRAST}), 0.0, 1.0);
  vec3 c2 = c * c, c4 = c2 * c2;
  c = 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + 0.4298 * c2 + 0.1191 * c - 0.00232;
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, ${SATURATION});
  return clamp(mat3(1.196879, -0.052897, -0.052972, -0.098021, 1.151903, -0.098043, -0.09903, -0.098961, 1.151074) * c, 0.0, 1.0);
}`
