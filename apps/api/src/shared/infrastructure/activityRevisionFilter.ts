export function activityRevisionFilter(revision: Date | undefined): { gte: Date; lt: Date } | undefined {
  if (revision === undefined) return undefined

  // PostgreSQL хранит микросекунды, JavaScript Date передаёт миллисекунды.
  return { gte: revision, lt: new Date(revision.getTime() + 1) }
}
