// Какая часть экрана ноутбука видна в конце интро — для фона задания в CSS
import { motion } from './motion'

const { display: [width, height], summit, finalHeight, phoneAspect, margin, safe } = motion
const ratio = width / height
// Озеро чуть выше экрана ноутбука: экран — строки 10–982 из 992
const LAKE = { rows: 992, top: 10, screenRows: 972 }

export const CROP = {
  '--ratio': ratio,
  '--margin': margin,
  '--summit-x': summit[0],
  '--summit-y': summit[1],
  '--by-height': (100 * height) / finalHeight,
  '--by-width': (100 * height) / finalHeight / phoneAspect,
  '--cover-height': 100 / safe,
  '--cover-width': 100 / safe / ratio,
  '--lake-height': LAKE.rows / LAKE.screenRows,
  '--lake-top': LAKE.top / LAKE.screenRows,
}
