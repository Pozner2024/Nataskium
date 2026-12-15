import type { ActivityKind, AnagramInput, ComboInput, CrosswordInput, FillBlanksInput, FlipPairsInput, GroupSortInput, IntroThemeKey, MatchingInput, MissingLettersInput, QuizInput, RankOrderInput, ShortAnswerInput, TrueFalseInput, WordSearchInput } from '@nataskium/shared/schemas'

export type LibraryGroupRow = { slug: string; names: unknown }

// Публичные поля задания: только то, что можно показать любому
export type LibraryQuizMeta = {
  number: number
  type: ActivityKind
  title: string
  groupSlug: string
  graded: boolean
  createdAt: Date
}

// Строка списка: вопросы не загружаются, их количество считает база. head — первые элементы содержимого для превью,
// introTheme уже приведён к ключу каталога
export type LibraryQuizListRow = LibraryQuizMeta & { questionCount: number; introTheme: IntroThemeKey; head: unknown[] }

// Публичное задание целиком, с правильными ответами: только для «Взять себе», в публичные ответы не попадает
export type LibraryQuizCopyRow = {
  id?: string
  teacherId?: string
  type: ActivityKind
  title: string
  showAnswers: boolean
  shuffleQuestions?: boolean
  gradingScale: unknown
  customGradingScale?: unknown
  groupSlug: string
  timerMode: string
  timeLimitSeconds: number | null
  introTheme: string
  questions: unknown
  updatedAt?: Date
}

export type LibraryListFilter = { group?: string; q?: string; type?: ActivityKind; offset: number; limit: number }

export type LibraryRepository = {
  // По порядку sort_order
  listGroups(): Promise<LibraryGroupRow[]>
  groupExists(slug: string): Promise<boolean>
  // Только публичные: is_public, не удалённые, не скрытые модерацией
  list(filter: LibraryListFilter): Promise<LibraryQuizListRow[]>
  // shareToken опубликованного задания — только для вызова игры на сервере, в ответы не попадает
  findPlayableShareToken(number: number): Promise<string | null>
  // То же условие публичности, но со всем содержимым для копирования
  findForCopy(number: number): Promise<LibraryQuizCopyRow | null>
}

// Адрес картинки по id; null — хранилище не настроено. Связывание с хранилищем — в app.ts
export type LibraryImageUrl = (imageId: string) => string | null

// Копии картинок для «Взять себе»: файл копируется внутри хранилища, строка картинки создаётся только после файла.
// Связывание с хранилищем и репозиторием картинок — в app.ts
export type LibraryImageCopier = {
  copyFile(fromImageId: string, toImageId: string): Promise<void>
  // false — учителя уже нет (аккаунт удалён при ещё действующем access-токене)
  createRow(imageId: string, teacherId: string): Promise<boolean>
  deleteRows(imageIds: readonly string[]): Promise<void>
  removeFiles(imageIds: readonly string[]): Promise<void>
}

// Создание задания учителя без публикации в библиотеку; в app.ts — createQuiz из features/quizzes
export type LibraryCreateCopy = (teacherId: string, input: QuizInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для сопоставления; в app.ts — createMatching из features/matchings
export type LibraryCreateMatchingCopy = (teacherId: string, input: MatchingInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «да/нет»; в app.ts — createTrueFalse из features/trueFalse
export type LibraryCreateTrueFalseCopy = (teacherId: string, input: TrueFalseInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «заполнения пропусков»; в app.ts — createFillBlanks из features/fillBlanks
export type LibraryCreateFillBlanksCopy = (teacherId: string, input: FillBlanksInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «сортировки по группам»; в app.ts — createGroupSort из features/groupSort
export type LibraryCreateGroupSortCopy = (teacherId: string, input: GroupSortInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «анаграммы»; в app.ts — createAnagram из features/anagram
export type LibraryCreateAnagramCopy = (teacherId: string, input: AnagramInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «открой пары»; в app.ts — createFlipPairs из features/flipPairs
export type LibraryCreateFlipPairsCopy = (teacherId: string, input: FlipPairsInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для кроссворда; в app.ts — createCrossword из features/crossword
export type LibraryCreateCrosswordCopy = (teacherId: string, input: CrosswordInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «поиска слов»; в app.ts — createWordSearch из features/wordSearch
export type LibraryCreateWordSearchCopy = (teacherId: string, input: WordSearchInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «расставь по порядку»; в app.ts — createRankOrder из features/rankOrder
export type LibraryCreateRankOrderCopy = (teacherId: string, input: RankOrderInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «короткого ответа»; в app.ts — createShortAnswer из features/shortAnswer
export type LibraryCreateShortAnswerCopy = (teacherId: string, input: ShortAnswerInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «пропущенных букв»; в app.ts — createMissingLetters из features/missingLetters
export type LibraryCreateMissingLettersCopy = (teacherId: string, input: MissingLettersInput, options: { isPublic: boolean }) => Promise<{ id: string }>

// То же для «комбинированного теста»; в app.ts — createCombo из features/combo
export type LibraryCreateComboCopy = (teacherId: string, input: ComboInput, options: { isPublic: boolean }) => Promise<{ id: string }>
