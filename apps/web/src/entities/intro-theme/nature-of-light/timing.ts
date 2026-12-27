// Отдельно от motion.ts: он считает оптику и грузится вместе со сценой, а радуга нужна и без неё
export const NATURE_OF_LIGHT_SECONDS = 7.5

export const smooth = (from: number, to: number, value: number) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return part * part * (3 - 2 * part)
}
