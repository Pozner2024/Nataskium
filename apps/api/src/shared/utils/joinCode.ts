import { randomInt } from 'node:crypto'

// 8 попыток 4-значного кода, затем плавный переход на 5 (4 попытки) → 6 (4) → 7 (2) → 8 (2) цифр
export const JOIN_CODE_LENGTH_SCHEDULE = [
  4, 4, 4, 4, 4, 4, 4, 4,
  5, 5, 5, 5,
  6, 6, 6, 6,
  7, 7,
  8, 8,
] as const

export function randomJoinCode(length: number): string {
  const min = 10 ** (length - 1)
  const max = 10 ** length
  return randomInt(min, max).toString()
}
