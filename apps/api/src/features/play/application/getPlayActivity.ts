import { assignCrosswordNumbers, splitCrosswordCells } from '@nataskium/shared/crossword'
import { extractGapAnswers, splitByGaps } from '@nataskium/shared/missing-letters'
import {
  ANAGRAM_ACTIVITY,
  COMBO_ACTIVITY,
  CROSSWORD_ACTIVITY,
  FILL_BLANKS_ACTIVITY,
  FLIP_PAIRS_ACTIVITY,
  GROUP_SORT_ACTIVITY,
  MISSING_LETTERS_ACTIVITY,
  PUZZLE_ACTIVITY,
  type PlayActivityResponse,
  type PlayAnagramResponse,
  type PlayComboBlock,
  type PlayComboResponse,
  type PlayCrosswordResponse,
  type PlayFillBlanksResponse,
  type PlayFlipPairsResponse,
  type PlayGroupSortResponse,
  type PlayMatchingResponse,
  type PlayMissingLettersResponse,
  type PlayPuzzleResponse,
  type PlayRankOrderResponse,
  type PlayShortAnswerResponse,
  type PlayTrueFalseResponse,
  type PlayWordSearchResponse,
  RANK_ORDER_ACTIVITY,
  SHORT_ANSWER_ACTIVITY,
  WORD_SEARCH_ACTIVITY,
} from '@nataskium/shared/schemas'
import type {
  PlayAnagramSource,
  PlayComboSource,
  PlayCrosswordSource,
  PlayFillBlanksSource,
  PlayFlipPairsSource,
  PlayGroupSortSource,
  PlayImageUrl,
  PlayMatchingSource,
  PlayMissingLettersSource,
  PlayPuzzleSource,
  PlayQuizSource,
  PlayRankOrderSource,
  PlayShortAnswerSource,
  PlayShuffle,
  PlaySwitchContext,
  PlayTrueFalseSource,
  PlayWordSearchSource,
  PlayableAnagram,
  PlayableCombo,
  PlayableCrossword,
  PlayableFillBlanks,
  PlayableFlipPairs,
  PlayableGroupSort,
  PlayableMatching,
  PlayableMissingLetters,
  PlayablePuzzle,
  PlayableRankOrder,
  PlayableShortAnswer,
  PlayableTrueFalse,
  PlayableWordSearch,
} from '../types'
import { AppError } from '../../../shared/errors'
import { assertNever } from '../../../shared/utils'
import { toPlayQuizResponse } from './getPlayQuiz'
import { isShareTokenFormat } from './loadPlayableQuiz'
import { playQuizNotFound } from './playErrors'
import { quizVersion } from './quizVersion'
import type { PlayActivityResolver, PlayableActivityEntry } from './resolvePlayableActivity'
import { scrambleWord } from './scrambleWord'

const SERVICE_UNAVAILABLE_STATUS = 503

// Связи пар в ответе нет: определения в порядке учителя, слова перемешаны заново при каждом запросе, без id (ADR-0013)
function toPlayMatchingResponse(matching: PlayableMatching, shuffle: PlayShuffle): PlayMatchingResponse {
  return {
    type: 'matching',
    matching: {
      title: matching.title,
      showAnswers: matching.showAnswers,
      timer: matching.timer,
      introTheme: matching.introTheme,
      version: quizVersion(matching),
      definitions: matching.pairs.map((pair) => pair.definition),
      terms: shuffle(matching.pairs.map((pair) => pair.term)),
    },
  }
}

// Правильных ответов в ответе нет: ученик видит только утверждения в порядке учителя
export function toPlayTrueFalseResponse(trueFalse: PlayableTrueFalse): PlayTrueFalseResponse {
  return {
    type: 'truefalse',
    trueFalse: {
      title: trueFalse.title,
      showAnswers: trueFalse.showAnswers,
      shuffleQuestions: Boolean(trueFalse.shuffleQuestions),
      timer: trueFalse.timer,
      introTheme: trueFalse.introTheme,
      version: quizVersion(trueFalse),
      statements: trueFalse.items.map((item) => item.statement),
    },
  }
}

// Правильных ответов в ответе нет: сегменты текста без пропусков, слова банка перемешаны сервером заново при каждом запросе
export function toPlayFillBlanksResponse(fillBlanks: PlayableFillBlanks, shuffle: PlayShuffle): PlayFillBlanksResponse {
  return {
    type: FILL_BLANKS_ACTIVITY,
    title: fillBlanks.title,
    showAnswers: fillBlanks.showAnswers,
    version: quizVersion(fillBlanks),
    timer: fillBlanks.timer,
    introTheme: fillBlanks.introTheme,
    segments: [...fillBlanks.segments],
    words: shuffle(fillBlanks.blanks),
  }
}

// Правильных ответов в ответе нет: названия групп в порядке учителя, все карточки перемешаны сервером заново при каждом запросе
export function toPlayGroupSortResponse(groupSort: PlayableGroupSort, shuffle: PlayShuffle): PlayGroupSortResponse {
  return {
    type: GROUP_SORT_ACTIVITY,
    title: groupSort.title,
    showAnswers: groupSort.showAnswers,
    version: quizVersion(groupSort),
    timer: groupSort.timer,
    introTheme: groupSort.introTheme,
    groups: groupSort.groups.map((group) => group.name),
    items: shuffle(groupSort.groups.flatMap((group) => group.items)),
  }
}

// Буквы каждого слова приведены к верхнему регистру и перемешаны сервером;
// при showAnswers: true отдаём targetLetters для подсветки букв на своих местах
export function toPlayAnagramResponse(anagram: PlayableAnagram, shuffle: PlayShuffle): PlayAnagramResponse {
  return {
    type: ANAGRAM_ACTIVITY,
    title: anagram.title,
    showAnswers: anagram.showAnswers,
    shuffleQuestions: Boolean(anagram.shuffleQuestions),
    version: quizVersion(anagram),
    timer: anagram.timer,
    introTheme: anagram.introTheme,
    items: anagram.items.map((item) => ({
      letters: scrambleWord(item.word, shuffle),
      hint: item.hint,
      ...(anagram.showAnswers ? { targetLetters: [...item.word.normalize('NFC').toUpperCase()] } : {}),
    })),
  }
}

// Удвоенная и перемешанная колода карточек: оценки нет, совпадения проверяются на клиенте по pairId (ADR-0021)
export function toPlayFlipPairsResponse(
  flipPairs: PlayableFlipPairs,
  imageUrl: PlayImageUrl,
  shuffle: PlayShuffle,
): PlayFlipPairsResponse {
  const deck = flipPairs.cards.flatMap((card, pairId) => {
    const resolvedUrl = card.imageId === null ? null : imageUrl(card.imageId)
    return [
      { pairId, text: card.text, imageUrl: resolvedUrl },
      { pairId, text: card.text, imageUrl: resolvedUrl },
    ]
  })
  return {
    type: FLIP_PAIRS_ACTIVITY,
    title: flipPairs.title,
    version: quizVersion(flipPairs),
    timer: flipPairs.timer,
    introTheme: flipPairs.introTheme,
    cards: shuffle(deck),
  }
}

function toPlayPuzzleResponse(puzzle: PlayablePuzzle, imageUrl: PlayImageUrl): PlayPuzzleResponse {
  const url = imageUrl(puzzle.content.imageId)
  if (url === null) throw new AppError(SERVICE_UNAVAILABLE_STATUS, 'Image storage is unavailable')
  return {
    type: PUZZLE_ACTIVITY,
    title: puzzle.title,
    version: quizVersion(puzzle),
    timer: puzzle.timer,
    introTheme: puzzle.introTheme,
    size: puzzle.content.size,
    imageUrl: url,
  }
}

// Кроссворд для ученика: только геометрия, номера и подсказки — без слов и букв
export function toPlayCrosswordResponse(crossword: PlayableCrossword): PlayCrosswordResponse {
  const numbered = assignCrosswordNumbers(crossword.content.words)
  return {
    type: CROSSWORD_ACTIVITY,
    title: crossword.title,
    showAnswers: crossword.showAnswers,
    version: quizVersion(crossword),
    timer: crossword.timer,
    introTheme: crossword.introTheme,
    width: crossword.content.width,
    height: crossword.content.height,
    words: numbered.map((item) => ({
      number: item.number,
      direction: item.direction,
      row: item.row,
      col: item.col,
      length: splitCrosswordCells(item.word).length,
      clue: item.clue,
    })),
  }
}

// Поиск слов для страницы задания: только сетка букв и количество слов, без координат
export function toPlayWordSearchResponse(wordSearch: PlayableWordSearch): PlayWordSearchResponse {
  return {
    type: WORD_SEARCH_ACTIVITY,
    title: wordSearch.title,
    showAnswers: wordSearch.showAnswers,
    version: quizVersion(wordSearch),
    timer: wordSearch.timer,
    introTheme: wordSearch.introTheme,
    width: wordSearch.content.width,
    height: wordSearch.content.height,
    allowDiagonals: wordSearch.content.allowDiagonals,
    grid: wordSearch.content.grid.map((row) => [...row]),
    wordCount: wordSearch.content.words.length,
  }
}

const RANK_ORDER_SHUFFLE_ATTEMPTS = 5

function shuffleRankOrderItems(
  items: ReadonlyArray<{ text: string; imageId: string | null }>,
  imageUrl: PlayImageUrl,
  shuffle: PlayShuffle,
): Array<{ text: string; imageUrl: string | null }> {
  const original = items.map((item) => ({
    text: item.text,
    imageUrl: item.imageId === null ? null : imageUrl(item.imageId),
  }))

  let shuffled = shuffle(original)
  for (let attempt = 1; attempt < RANK_ORDER_SHUFFLE_ATTEMPTS; attempt++) {
    if (shuffled.some((item, index) => item.text !== original[index]?.text)) break
    shuffled = shuffle(original)
  }
  if (shuffled.length >= 2 && shuffled.every((item, index) => item.text === original[index]?.text)) {
    const first = shuffled[0]!
    shuffled = [shuffled[1]!, first, ...shuffled.slice(2)]
  }
  return shuffled
}

// Карточки перемешиваются сервером и гарантированно не совпадают с правильным порядком
export function toPlayRankOrderResponse(
  rankOrder: PlayableRankOrder,
  imageUrl: PlayImageUrl,
  shuffle: PlayShuffle,
): PlayRankOrderResponse {
  return {
    type: RANK_ORDER_ACTIVITY,
    title: rankOrder.title,
    showAnswers: rankOrder.showAnswers,
    isGraded: rankOrder.gradingScale !== null,
    version: quizVersion(rankOrder),
    timer: rankOrder.timer,
    introTheme: rankOrder.introTheme,
    prompt: rankOrder.prompt,
    startLabel: rankOrder.startLabel,
    endLabel: rankOrder.endLabel,
    items: shuffleRankOrderItems(rankOrder.items, imageUrl, shuffle),
  }
}

// Для страницы задания: только вопросы и картинки, без answers и без imageId
export function toPlayShortAnswerResponse(
  shortAnswer: PlayableShortAnswer,
  imageUrl: PlayImageUrl,
): PlayShortAnswerResponse {
  return {
    type: SHORT_ANSWER_ACTIVITY,
    title: shortAnswer.title,
    showAnswers: shortAnswer.showAnswers,
    shuffleQuestions: Boolean(shortAnswer.shuffleQuestions),
    version: quizVersion(shortAnswer),
    timer: shortAnswer.timer,
    introTheme: shortAnswer.introTheme,
    questions: shortAnswer.questions.map((question) => ({
      text: question.text,
      imageUrl: question.imageId === null ? null : imageUrl(question.imageId),
    })),
  }
}

// Для страницы задания: только видимые фрагменты и перемешанные варианты, без скрытых букв, gapLength и imageId
export function toPlayMissingLettersResponse(
  activity: PlayableMissingLetters,
  imageUrl: PlayImageUrl,
  shuffle: PlayShuffle,
): PlayMissingLettersResponse {
  const { content } = activity
  const isChoices = content.answerMode === 'choices'

  if (content.format === 'text') {
    const expected = extractGapAnswers(content.text, content.gaps)
    return {
      type: MISSING_LETTERS_ACTIVITY,
      title: activity.title,
      showAnswers: activity.showAnswers,
      shuffleQuestions: false,
      version: quizVersion(activity),
      timer: activity.timer,
      introTheme: activity.introTheme,
      answerMode: content.answerMode,
      content: {
        format: 'text',
        segments: splitByGaps(content.text, content.gaps),
        ...(isChoices
          ? { choices: content.gaps.map((gap, index) => shuffle([expected[index]!, ...gap.distractors])) }
          : {}),
      },
    }
  }

  return {
    type: MISSING_LETTERS_ACTIVITY,
    title: activity.title,
    showAnswers: activity.showAnswers,
    shuffleQuestions: Boolean(activity.shuffleQuestions),
    version: quizVersion(activity),
    timer: activity.timer,
    introTheme: activity.introTheme,
    answerMode: content.answerMode,
    content: {
      format: 'words',
      items: content.items.map((item) => {
        const expected = extractGapAnswers(item.word, item.gaps)
        return {
          segments: splitByGaps(item.word, item.gaps),
          hint: item.hint,
          imageUrl: item.imageId === null ? null : imageUrl(item.imageId),
          ...(isChoices
            ? { choices: item.gaps.map((gap, index) => shuffle([expected[index]!, ...gap.distractors])) }
            : {}),
        }
      }),
    },
  }
}

export function toPlayComboResponse(
  combo: PlayableCombo,
  imageUrl: PlayImageUrl,
  shuffle: PlayShuffle,
): PlayComboResponse {
  const urlOf = (imageId: string | null) => (imageId === null ? null : imageUrl(imageId))
  const blocks: PlayComboBlock[] = combo.blocks.map((block) => {
    switch (block.kind) {
      case 'quiz':
        return {
          kind: 'quiz',
          text: block.question.text,
          imageUrl: urlOf(block.question.imageId),
          options: block.question.options.map((option) => ({ text: option.text, imageUrl: urlOf(option.imageId) })),
          selectCount: block.question.options.filter((option) => option.isCorrect).length,
        }
      case 'truefalse':
        return { kind: 'truefalse', statement: block.item.statement }
      case 'shortanswer':
        return { kind: 'shortanswer', text: block.question.text, imageUrl: urlOf(block.question.imageId) }
      case 'anagram':
        return {
          kind: 'anagram',
          letters: scrambleWord(block.item.word, shuffle),
          hint: block.item.hint,
          ...(combo.showAnswers ? { targetLetters: [...block.item.word.normalize('NFC').toUpperCase()] } : {}),
        }
      case 'missingletters': {
        const expected = extractGapAnswers(block.item.word, block.item.gaps)
        return {
          kind: 'missingletters',
          answerMode: block.answerMode,
          segments: splitByGaps(block.item.word, block.item.gaps),
          hint: block.item.hint,
          imageUrl: urlOf(block.item.imageId),
          ...(block.answerMode === 'choices'
            ? { choices: block.item.gaps.map((gap, index) => shuffle([expected[index]!, ...gap.distractors])) }
            : {}),
        }
      }
      case 'rankorder':
        return {
          kind: 'rankorder',
          prompt: block.content.prompt,
          startLabel: block.content.startLabel,
          endLabel: block.content.endLabel,
          items: shuffleRankOrderItems(block.content.items, imageUrl, shuffle),
        }
      default:
        return assertNever(block)
    }
  })

  return {
    type: COMBO_ACTIVITY,
    title: combo.title,
    showAnswers: combo.showAnswers,
    shuffleQuestions: Boolean(combo.shuffleQuestions),
    version: quizVersion(combo),
    timer: combo.timer,
    introTheme: combo.introTheme,
    blocks,
  }
}

type GetPlayActivityDeps =
  | {
      resolver: PlayActivityResolver
      imageUrl: PlayImageUrl
      shuffle: PlayShuffle
    }
  | {
      resolver?: undefined
      quizzes: PlayQuizSource
      matchings: PlayMatchingSource
      trueFalses: PlayTrueFalseSource
      fillBlanks: PlayFillBlanksSource
      groupSort: PlayGroupSortSource
      anagram: PlayAnagramSource
      flipPairs: PlayFlipPairsSource
      puzzle?: PlayPuzzleSource
      crossword: PlayCrosswordSource
      wordSearch: PlayWordSearchSource
      rankOrder: PlayRankOrderSource
      shortAnswer: PlayShortAnswerSource
      missingLetters: PlayMissingLettersSource
      combo: PlayComboSource
      imageUrl: PlayImageUrl
      shuffle: PlayShuffle
    }

function entryToPlayResponse(
  entry: PlayableActivityEntry,
  imageUrl: PlayImageUrl,
  shuffle: PlayShuffle,
): PlayActivityResponse {
  switch (entry.type) {
    case 'quiz':
      return toPlayQuizResponse(entry.activity, imageUrl)
    case 'matching':
      return toPlayMatchingResponse(entry.activity, shuffle)
    case 'truefalse':
      return toPlayTrueFalseResponse(entry.activity)
    case 'fillblanks':
      return toPlayFillBlanksResponse(entry.activity, shuffle)
    case 'groupsort':
      return toPlayGroupSortResponse(entry.activity, shuffle)
    case 'anagram':
      return toPlayAnagramResponse(entry.activity, shuffle)
    case 'flippairs':
      return toPlayFlipPairsResponse(entry.activity, imageUrl, shuffle)
    case 'puzzle':
      return toPlayPuzzleResponse(entry.activity, imageUrl)
    case 'crossword':
      return toPlayCrosswordResponse(entry.activity)
    case 'wordsearch':
      return toPlayWordSearchResponse(entry.activity)
    case 'rankorder':
      return toPlayRankOrderResponse(entry.activity, imageUrl, shuffle)
    case 'shortanswer':
      return toPlayShortAnswerResponse(entry.activity, imageUrl)
    case 'missingletters':
      return toPlayMissingLettersResponse(entry.activity, imageUrl, shuffle)
    case 'combo':
      return toPlayComboResponse(entry.activity, imageUrl, shuffle)
    default:
      return assertNever(entry)
  }
}

// Одна ссылка /play/<shareToken> для любого типа: токены уникальны на всю таблицу.
// При передаче resolver используется единый запрос к БД с поддержкой переключения шаблона
export function makeGetPlayActivity(deps: GetPlayActivityDeps) {
  return async function getPlayActivity(
    shareToken: string,
    context?: PlaySwitchContext,
  ): Promise<PlayActivityResponse> {
    if (!isShareTokenFormat(shareToken)) throw playQuizNotFound()
    if (deps.resolver) {
      const resolved = await deps.resolver.resolveForGet(shareToken, context)
      if (resolved === null) throw playQuizNotFound()
      const base = entryToPlayResponse(resolved.entry, deps.imageUrl, deps.shuffle)
      if (resolved.compatibleTemplates === undefined) return base
      return {
        ...base,
        originalType: resolved.originalType,
        compatibleTemplates: resolved.compatibleTemplates,
      }
    }
    const quiz = await deps.quizzes.findByShareToken(shareToken, context)
    if (quiz !== null) return toPlayQuizResponse(quiz, deps.imageUrl)
    const matching = await deps.matchings.findByShareToken(shareToken, context)
    if (matching !== null) return toPlayMatchingResponse(matching, deps.shuffle)
    const trueFalse = await deps.trueFalses.findByShareToken(shareToken, context)
    if (trueFalse !== null) return toPlayTrueFalseResponse(trueFalse)
    const fillBlanks = await deps.fillBlanks.findByShareToken(shareToken, context)
    if (fillBlanks !== null) return toPlayFillBlanksResponse(fillBlanks, deps.shuffle)
    const groupSort = await deps.groupSort.findByShareToken(shareToken, context)
    if (groupSort !== null) return toPlayGroupSortResponse(groupSort, deps.shuffle)
    const anagram = await deps.anagram.findByShareToken(shareToken, context)
    if (anagram !== null) return toPlayAnagramResponse(anagram, deps.shuffle)
    const flipPairs = await deps.flipPairs.findByShareToken(shareToken, context)
    if (flipPairs !== null) return toPlayFlipPairsResponse(flipPairs, deps.imageUrl, deps.shuffle)
    const puzzle = await deps.puzzle?.findByShareToken(shareToken, context)
    if (puzzle) return toPlayPuzzleResponse(puzzle, deps.imageUrl)
    const crossword = await deps.crossword.findByShareToken(shareToken, context)
    if (crossword !== null) return toPlayCrosswordResponse(crossword)
    const wordSearch = await deps.wordSearch.findByShareToken(shareToken, context)
    if (wordSearch !== null) return toPlayWordSearchResponse(wordSearch)
    const rankOrder = await deps.rankOrder.findByShareToken(shareToken, context)
    if (rankOrder !== null) return toPlayRankOrderResponse(rankOrder, deps.imageUrl, deps.shuffle)
    const shortAnswer = await deps.shortAnswer.findByShareToken(shareToken, context)
    if (shortAnswer !== null) return toPlayShortAnswerResponse(shortAnswer, deps.imageUrl)
    const missingLetters = await deps.missingLetters.findByShareToken(shareToken, context)
    if (missingLetters !== null) return toPlayMissingLettersResponse(missingLetters, deps.imageUrl, deps.shuffle)
    const combo = await deps.combo.findByShareToken(shareToken, context)
    if (combo !== null) return toPlayComboResponse(combo, deps.imageUrl, deps.shuffle)
    throw playQuizNotFound()
  }
}
