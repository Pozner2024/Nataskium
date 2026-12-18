export function activityEtag(response: Response): string {
  const etag = response.headers.get('etag')
  if (!response.ok || !etag) throw new Error(`Expected an activity ETag (HTTP ${response.status})`)
  return etag
}

// Для напрямую посеянной строки или отсутствующей записи, которую нельзя открыть через тестируемый маршрут.
export function fixtureActivityEtag(id: string, updatedAt: Date): string {
  return `"${id}:${updatedAt.toISOString()}"`
}
