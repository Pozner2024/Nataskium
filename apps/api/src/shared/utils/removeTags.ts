// Один проход оставил бы тег, собранный из вложенных: <<tag>tag> после удаления внутреннего снова даёт <tag>
export function removeTags(text: string, pattern: RegExp): string {
  let cleaned = text
  let previous: string
  do {
    previous = cleaned
    cleaned = cleaned.replace(pattern, '')
  } while (cleaned !== previous)
  return cleaned
}
