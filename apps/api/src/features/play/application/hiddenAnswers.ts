import type { ActivityKind } from '@nataskium/shared/schemas'
import type { ParsedActivity } from '@nataskium/shared/template-switch'

// Форматы, в которых ответы исходного задания читаются из ответа GET или подтверждаются по ходу игры.
// «Открой пары» здесь для любого исходника: pairId повторяет порядок карточек, а по нему восстанавливаются связи и правильный порядок
const REVEALING_TEMPLATES: ReadonlySet<ActivityKind> = new Set([
  'flippairs',
  'matching',
  'fillblanks',
  'groupsort',
  'missingletters',
  // Длины слов видны сразу, а проверка по одному слову подтверждает догадку
  'crossword',
])

// В этих заданиях тексты ответов и так на экране: викторина из них ничего нового не показывает
const VISIBLE_ANSWER_SOURCES: ReadonlySet<ActivityKind> = new Set(['matching', 'fillblanks', 'groupsort'])

function hasGappedWords(source: ParsedActivity): boolean {
  return source.type === 'missingletters' || (source.type === 'combo' && source.blocks.some((block) => block.kind === 'missingletters'))
}

// Учитель скрыл ответы, а переключённый формат показал бы их гостю
export function revealsHiddenAnswers(source: ParsedActivity, template: ActivityKind): boolean {
  // У «Открой пары» showAnswers всегда false, но скрывать там нечего
  if (template === source.type || source.type === 'flippairs' || source.settings.showAnswers) return false
  if (template === 'quiz') return !VISIBLE_ANSWER_SOURCES.has(source.type)
  // Подсказка анаграммы из этих заданий — определение, название группы или предложение: пара видна сразу
  // А в «Пропущенных буквах» слово с пропуском уже видно: лишние буквы анаграммы и есть ответ
  if (template === 'anagram') return VISIBLE_ANSWER_SOURCES.has(source.type) || hasGappedWords(source)
  return REVEALING_TEMPLATES.has(template)
}
