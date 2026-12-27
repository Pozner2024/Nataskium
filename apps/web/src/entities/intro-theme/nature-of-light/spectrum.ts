import { RED, VIOLET, tracePath } from './optics'

type Rgb = [number, number, number]

export const SPECTRUM_WIDTH = 256
export const SPECTRUM_HEIGHT = 64
const SAMPLES = 160

const lobe = (x: number, peak: number, left: number, right: number) => Math.exp(-0.5 * ((x - peak) / (x < peak ? left : right)) ** 2)

// Функции цветового соответствия CIE 1931 в приближении Уаймена, Слоуна и Ширли (длина волны в нм)
function colourMatching(wavelength: number): Rgb {
  const nm = wavelength * 1000
  return [
    1.056 * lobe(nm, 599.8, 37.9, 31) + 0.362 * lobe(nm, 442, 16, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2),
    0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
    1.217 * lobe(nm, 437, 11.8, 36) + 0.681 * lobe(nm, 459, 26, 13.8),
  ]
}

// Глаз видит края спектра тусклыми: приподнимаем их, чтобы фиолетовый и красный читались на экране
const EDGE_LIFT = 0.38
// Доля белого поверх минимума, который возвращает цвет в охват sRGB: насыщенно, но не кислотно
const SOFTNESS = 0.02

// Линейный sRGB монохроматического света
export function wavelengthColour(wavelength: number): Rgb {
  const [x, y, z] = colourMatching(wavelength)
  const linear: Rgb = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z]
  // Сине-зелёные цвета вне охвата разбавляются белым, а у красного края лишнее просто срезается: иначе он розовеет
  const white = Math.max(0, -linear[0]) * 0.8
  const peak = Math.max(...linear) + white
  const level = peak ** -EDGE_LIFT
  return linear.map((value) => (Math.max(0, value + white) + SOFTNESS * peak) * level) as Rgb
}

// Поперечное место цвета в веере на линзе: 0 — фиолетовый край, 1 — красный
export function spectrumPosition(wavelength: number): number {
  const at = (value: number) => tracePath(value).points[4]![1]
  return (at(wavelength) - at(VIOLET)) / (at(RED) - at(VIOLET))
}

// Таблица «место поперёк веера × ширина луча относительно веера». Узкий веер — цвета ещё перекрываются и дают белый
// с цветной каймой, широкий — чистый непрерывный спектр. Сумма всех цветов ровно белая
export function bakeSpectrum(): Float32Array<ArrayBuffer> {
  const samples = Array.from({ length: SAMPLES }, (_, index) => {
    const wavelength = VIOLET + ((RED - VIOLET) * (index + 0.5)) / SAMPLES
    return { place: spectrumPosition(wavelength), colour: wavelengthColour(wavelength) }
  })
  const total = [0, 1, 2].map((channel) => samples.reduce((sum, { colour }) => sum + colour[channel]!, 0))

  const data = new Float32Array(SPECTRUM_WIDTH * SPECTRUM_HEIGHT * 4)
  for (let row = 0; row < SPECTRUM_HEIGHT; row++) {
    const sigma = rowSigma(row)
    for (let column = 0; column < SPECTRUM_WIDTH; column++) {
      const place = 0.5 + (2 * (column + 0.5) / SPECTRUM_WIDTH - 1) * (0.5 + 3 * sigma)
      const offset = (row * SPECTRUM_WIDTH + column) * 4
      for (const sample of samples) {
        const weight = Math.exp(-0.5 * ((place - sample.place) / sigma) ** 2)
        for (let channel = 0; channel < 3; channel++) data[offset + channel]! += (sample.colour[channel]! / total[channel]!) * weight
      }
      data[offset + 3] = 1
    }
  }
  return data
}

// Обратна координате y = s / (s + 0,25) в шейдере
export function rowSigma(row: number): number {
  const y = (row + 0.5) / SPECTRUM_HEIGHT
  return (0.25 * y) / (1 - y)
}
