// Какая часть экрана ноутбука видна в конце интро — для фона задания в CSS. Закат занимает весь экран, середина в центре
import { motion } from './motion'

const { display: [width, height], phoneHeight, safe } = motion

export const CROP = {
  '--ratio': width / height,
  '--by-height': (100 * height) / phoneHeight,
  '--by-width': (100 * height) / (width * safe),
}
