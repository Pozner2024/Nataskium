export function buildQuestionOrder(length: number, shuffle: boolean): number[] {
  const order = Array.from({ length }, (_, index) => index)
  if (!shuffle || length <= 1) return order
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const current = order[i]!
    order[i] = order[j]!
    order[j] = current
  }
  return order
}

export function mapAnswersToOriginal<T>(answers: readonly T[], order: readonly number[], fallback: T): T[] {
  const result = Array.from({ length: order.length }, () => fallback)
  for (let displayIndex = 0; displayIndex < order.length; displayIndex++) {
    const originalIndex = order[displayIndex]
    if (originalIndex !== undefined && originalIndex >= 0 && originalIndex < result.length) {
      result[originalIndex] = answers[displayIndex] ?? fallback
    }
  }
  return result
}

export function mapOriginalToDisplay<T>(items: readonly T[], order: readonly number[]): T[] {
  return order.map((originalIndex) => items[originalIndex]!).filter((item) => item !== undefined)
}
