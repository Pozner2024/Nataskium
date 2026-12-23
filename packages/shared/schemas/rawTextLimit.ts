// Одна буква может прийти разложенной: до 4 единиц UTF-16 вместо одной после NFC
const MAX_UNITS_PER_CHARACTER = 4

// Предел для сырого текста, который ещё предстоит нормализовать. NFC на длинной цепочке знаков ударения
// растёт как квадрат длины, поэтому слишком длинный текст отклоняется раньше, с abort
export function rawTextLimit(maxLength: number, error: string) {
  return [maxLength * MAX_UNITS_PER_CHARACTER, { error, abort: true }] as const
}
