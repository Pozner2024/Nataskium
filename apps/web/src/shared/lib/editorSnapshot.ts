// Для сравнения снятая галочка равна отсутствующему флагу. В PATCH явный false нужен для повторной публикации.
export function editorSnapshot<T extends { hiddenFromLibrary?: boolean }>(draft: T): string {
  return JSON.stringify({ ...draft, hiddenFromLibrary: draft.hiddenFromLibrary || undefined })
}
