// Рекурсивно сортируем ключи объектов, чтобы JSONB из PostgreSQL и JS-объекты в памяти давали одинаковый хэш
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryVal]) => entryVal !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${entries.map(([key, entryVal]) => `${JSON.stringify(key)}:${canonicalStringify(entryVal)}`).join(',')}}`
}
