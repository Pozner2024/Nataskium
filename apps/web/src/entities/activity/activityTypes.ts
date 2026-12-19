import { ACTIVITY_KINDS } from '@nataskium/shared/schemas'
import type { ActivityType } from './types'

export type ActivityTypeColor = 'blue' | 'green' | 'orange' | 'night'

// Порядок — как в выборе типа при создании задания. Подписи — gameTypes.{type}.name и .description в переводах
export const ACTIVITY_TYPES: Record<ActivityType, { icon: string; color: ActivityTypeColor }> = {
  quiz: { icon: 'M5 5h14v4H5zM5 15h14v4H5z', color: 'blue' },
  // Две колонки карточек со скрещёнными связями
  matching: { icon: 'M3 5h6v4H3zM3 15h6v4H3zM15 5h6v4h-6zM15 15h6v4h-6zM9 7l6 10M9 17l6-10', color: 'night' },
  // Галочка и крестик
  truefalse: { icon: 'M3 8l3 3 5-6M13 5l7 7M20 5l-7 7M4 16h16M4 20h16', color: 'blue' },
  // Две строки текста с выделенными рамками пропусков
  fillblanks: { icon: 'M4 7h5M12 5h8v4h-8zM4 15h8v4H4zM15 17h5', color: 'green' },
  // Карточка сверху и две корзины-группы снизу
  groupsort: { icon: 'M7 3h10v5H7zM3 13h8v8H3zM13 13h8v8h-8zM12 8v3', color: 'orange' },
  // Три плитки букв с перестановкой
  anagram: { icon: 'M3 5h5v6H3zM9.5 13h5v6h-5zM16 5h5v6h-5zM8 8h8M6 16h3.5', color: 'green' },
  // Сетка 2×2 карточек, две открыты
  flippairs: { icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', color: 'orange' },
  // Пересекающиеся слова кроссворда
  crossword: { icon: 'M3 5h12v4H3zM9 5h4v14H9zM9 15h12v4H9zM17 10h4v9h-4z', color: 'blue' },
  // Сетка букв с выделенной строкой
  wordsearch: { icon: 'M4 4h16v16H4zM4 9.5h16M4 14.5h16M9.5 4v16M14.5 4v16M6 12h12', color: 'green' },
  // Три карточки в столбик и стрелки перестановки
  rankorder: { icon: 'M4 5h10v3.5H4zM4 10.25h10v3.5H4zM4 15.5h10V19H4zM18 6v12M16 8l2-2 2 2M16 16l2 2 2-2', color: 'orange' },
  // Вопрос сверху и поле ввода с курсором снизу
  shortanswer: { icon: 'M4 5h16M4 9h10M4 13h16v6H4zM8 15v2', color: 'blue' },
  // Слово из плиток букв с пустым пропуском в центре
  missingletters: { icon: 'M3 8h4v8H3zM9.5 8h5v8h-5zM17 8h4v8h-4zM5 12h0M19 12h0', color: 'orange' },
  puzzle: { icon: 'M4 5h6a2.5 2.5 0 1 1 4 0h5v6a2.5 2.5 0 1 1 0 4v5h-6a2.5 2.5 0 1 0-4 0H4v-5a2.5 2.5 0 1 0 0-4z', color: 'green' },
  // Микс блоков разных типов (2×2 сетка с разными фигурами)
  combo: { icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 16.5h7M16.5 13v7', color: 'night' },
}

export const ACTIVITY_COUNT_KEYS: Record<ActivityType, { teacher: string; library: string }> = {
  quiz: { teacher: 'teacher.activities.questions', library: 'library.questions' },
  matching: { teacher: 'teacher.activities.pairs', library: 'teacher.activities.pairs' },
  truefalse: { teacher: 'teacher.activities.statements', library: 'library.statements' },
  fillblanks: { teacher: 'teacher.activities.blanks', library: 'library.blanks' },
  groupsort: { teacher: 'teacher.activities.cards', library: 'library.cards' },
  anagram: { teacher: 'teacher.activities.words', library: 'library.words' },
  flippairs: { teacher: 'teacher.activities.pairs', library: 'teacher.activities.pairs' },
  crossword: { teacher: 'teacher.activities.words', library: 'library.words' },
  wordsearch: { teacher: 'teacher.activities.words', library: 'library.words' },
  rankorder: { teacher: 'teacher.activities.cards', library: 'library.cards' },
  shortanswer: { teacher: 'teacher.activities.questions', library: 'library.questions' },
  missingletters: { teacher: 'teacher.activities.blanks', library: 'library.blanks' },
  puzzle: { teacher: 'teacher.activities.pieces', library: 'teacher.activities.pieces' },
  combo: { teacher: 'teacher.activities.questions', library: 'library.questions' },
}

export const ACTIVITY_TYPE_ORDER: ActivityType[] = [...ACTIVITY_KINDS]
