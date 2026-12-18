import type { FillBlanksInput } from '@nataskium/shared/schemas'

export type StoredFillBlanks = FillBlanksInput & {
  id: string
  shareToken: string
  joinCode: string
  createdAt: Date
  updatedAt: Date
}

// Каждый метод с teacherId сам проверяет владельца, тип и deletedAt: чужое, удалённое и задание другого типа
// неотличимы от отсутствующего
export type FillBlanksRepository = {
  // Задания всех типов, только неудалённые: лимит общий (ADR-0013, ADR-0016, ADR-0017)
  countByTeacher(teacherId: string): Promise<number>
  groupExists(slug: string): Promise<boolean>
  findOwned(id: string, teacherId: string): Promise<StoredFillBlanks | null>
  // null — shareToken уже занят (повторная попытка с новым токеном делается в use-case);
  // 'referenceMissing' — нет учителя или группы (внешний ключ), причину выясняет use-case.
  // isPublic по умолчанию true (ADR-0002); копия из библиотеки — false (ADR-0005)
  create(
    teacherId: string,
    input: FillBlanksInput,
    shareToken: string,
    joinCode: string,
    isPublic?: boolean,
    folderId?: string,
  ): Promise<StoredFillBlanks | null | 'referenceMissing'>
  updateOwned(id: string, teacherId: string, input: FillBlanksInput, expectedRevision?: Date): Promise<StoredFillBlanks | null>
  softDeleteOwned(id: string, teacherId: string): Promise<boolean>
  // Для ученика: без владельца, но удалённое и задание другого типа не находятся
  findByShareToken(token: string): Promise<StoredFillBlanks | null>
}
