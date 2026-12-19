import type { ActivityKind } from '../schemas'

// Разделы кабинета учителя, без языкового префикса. Здесь, а не в web: модуль без Nuxt — его берут и чистые
// функции фронтенда (куда вести после входа), и unit-тесты
export const TEACHER_PAGE_PATHS = {
  activities: '/teacher',
  create: '/teacher/create',
  ai: '/teacher/ai',
  plan: '/teacher/plan',
  trash: '/teacher/trash',
  settings: '/teacher/settings',
  quizNew: '/teacher/quiz/new',
  // К адресу добавляется /<id>
  quizEdit: '/teacher/quiz',
  matchingNew: '/teacher/matching/new',
  // К адресу добавляется /<id>
  matchingEdit: '/teacher/matching',
  trueFalseNew: '/teacher/true-false/new',
  // К адресу добавляется /<id>
  trueFalseEdit: '/teacher/true-false',
  fillblanks: {
    new: '/teacher/fill-blanks/new',
    edit: (id: string) => `/teacher/fill-blanks/${id}`,
  },
  groupsort: {
    new: '/teacher/group-sort/new',
    edit: (id: string) => `/teacher/group-sort/${id}`,
  },
  anagram: {
    new: '/teacher/anagram/new',
    edit: (id: string) => `/teacher/anagram/${id}`,
  },
  flippairs: {
    new: '/teacher/flip-pairs/new',
    edit: (id: string) => `/teacher/flip-pairs/${id}`,
  },
  crossword: {
    new: '/teacher/crossword/new',
    edit: (id: string) => `/teacher/crossword/${id}`,
  },
  wordsearch: {
    new: '/teacher/word-search/new',
    edit: (id: string) => `/teacher/word-search/${id}`,
  },
  rankorder: {
    new: '/teacher/rank-order/new',
    edit: (id: string) => `/teacher/rank-order/${id}`,
  },
  shortanswer: {
    new: '/teacher/short-answer/new',
    edit: (id: string) => `/teacher/short-answer/${id}`,
  },
  missingletters: {
    new: '/teacher/missing-letters/new',
    edit: (id: string) => `/teacher/missing-letters/${id}`,
  },
  puzzle: {
    new: '/teacher/puzzle/new',
    edit: (id: string) => `/teacher/puzzle/${id}`,
  },
  combo: {
    new: '/teacher/combo/new',
    edit: (id: string) => `/teacher/combo/${id}`,
  },
} as const

const NEW_ACTIVITY_PATHS: Record<ActivityKind, string> = {
  quiz: TEACHER_PAGE_PATHS.quizNew,
  matching: TEACHER_PAGE_PATHS.matchingNew,
  truefalse: TEACHER_PAGE_PATHS.trueFalseNew,
  fillblanks: TEACHER_PAGE_PATHS.fillblanks.new,
  groupsort: TEACHER_PAGE_PATHS.groupsort.new,
  anagram: TEACHER_PAGE_PATHS.anagram.new,
  flippairs: TEACHER_PAGE_PATHS.flippairs.new,
  crossword: TEACHER_PAGE_PATHS.crossword.new,
  wordsearch: TEACHER_PAGE_PATHS.wordsearch.new,
  rankorder: TEACHER_PAGE_PATHS.rankorder.new,
  shortanswer: TEACHER_PAGE_PATHS.shortanswer.new,
  missingletters: TEACHER_PAGE_PATHS.missingletters.new,
  puzzle: TEACHER_PAGE_PATHS.puzzle.new,
  combo: TEACHER_PAGE_PATHS.combo.new,
}

const EDIT_ACTIVITY_PATHS: Record<ActivityKind, (id: string) => string> = {
  quiz: (id) => `${TEACHER_PAGE_PATHS.quizEdit}/${id}`,
  matching: (id) => `${TEACHER_PAGE_PATHS.matchingEdit}/${id}`,
  truefalse: (id) => `${TEACHER_PAGE_PATHS.trueFalseEdit}/${id}`,
  fillblanks: TEACHER_PAGE_PATHS.fillblanks.edit,
  groupsort: TEACHER_PAGE_PATHS.groupsort.edit,
  anagram: TEACHER_PAGE_PATHS.anagram.edit,
  flippairs: TEACHER_PAGE_PATHS.flippairs.edit,
  crossword: TEACHER_PAGE_PATHS.crossword.edit,
  wordsearch: TEACHER_PAGE_PATHS.wordsearch.edit,
  rankorder: TEACHER_PAGE_PATHS.rankorder.edit,
  shortanswer: TEACHER_PAGE_PATHS.shortanswer.edit,
  missingletters: TEACHER_PAGE_PATHS.missingletters.edit,
  puzzle: TEACHER_PAGE_PATHS.puzzle.edit,
  combo: TEACHER_PAGE_PATHS.combo.edit,
}

export function newActivityPath(kind: ActivityKind): string {
  return NEW_ACTIVITY_PATHS[kind]
}

export function editActivityPath(kind: ActivityKind, id: string): string {
  return EDIT_ACTIVITY_PATHS[kind](id)
}

export function activityStatsPath(id: string): string {
  return `/teacher/activities/${id}/stats`
}
