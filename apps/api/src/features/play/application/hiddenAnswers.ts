import type { ActivityKind } from '@nataskium/shared/schemas'
import type { ParsedActivity } from '@nataskium/shared/template-switch'

// Форматы, в которых ответы исходного задания читаются прямо из ответа GET. «Открой пары» здесь для любого исходника:
// pairId повторяет порядок карточек, а по нему восстанавливаются связи и правильный порядок
const REVEALING_TEMPLATES: ReadonlySet<ActivityKind> = new Set([
  'flippairs',
  'matching',
  'fillblanks',
  'groupsort',
  'missingletters',
])

// В этих заданиях тексты ответов и так на экране: викторина из них ничего нового не показывает
const VISIBLE_ANSWER_SOURCES: ReadonlySet<ActivityKind> = new Set(['matching', 'fillblanks', 'groupsort'])

// Учитель скрыл ответы, а переключённый формат показал бы их гостю
export function revealsHiddenAnswers(source: ParsedActivity, template: ActivityKind): boolean {
  // У «Открой пары» showAnswers всегда false, но скрывать там нечего
  if (template === source.type || source.type === 'flippairs' || source.settings.showAnswers) return false
  if (template === 'quiz') return !VISIBLE_ANSWER_SOURCES.has(source.type)
  // В сопоставлении банк слов уже виден: длины слов и пересечения сетки кроссворда однозначно восстанавливают пары
  if (template === 'crossword' && source.type === 'matching') return true
  return REVEALING_TEMPLATES.has(template)
}
