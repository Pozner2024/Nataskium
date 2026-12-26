import {
  makeGetPlayActivity as makeGetPlayActivityFromResolver,
  type PlayActivityResolver,
  type PlayImageUrl,
  type PlayShuffle,
  type PlaySwitchContext,
} from '../../src/features/play'

type Entry = NonNullable<Awaited<ReturnType<PlayActivityResolver['resolveForGet']>>>['entry']
type Sources = Omit<PlayActivityResolver['sources'], 'puzzle'> & Partial<Pick<PlayActivityResolver['sources'], 'puzzle'>>

async function findEntry(sources: Sources, token: string, context?: PlaySwitchContext): Promise<Entry | null> {
  const quizzes = await sources.quizzes.findByShareToken(token, context)
  if (quizzes) return { type: 'quiz', activity: quizzes }
  const matchings = await sources.matchings.findByShareToken(token, context)
  if (matchings) return { type: 'matching', activity: matchings }
  const trueFalses = await sources.trueFalses.findByShareToken(token, context)
  if (trueFalses) return { type: 'truefalse', activity: trueFalses }
  const fillBlanks = await sources.fillBlanks.findByShareToken(token, context)
  if (fillBlanks) return { type: 'fillblanks', activity: fillBlanks }
  const groupSort = await sources.groupSort.findByShareToken(token, context)
  if (groupSort) return { type: 'groupsort', activity: groupSort }
  const anagram = await sources.anagram.findByShareToken(token, context)
  if (anagram) return { type: 'anagram', activity: anagram }
  const flipPairs = await sources.flipPairs.findByShareToken(token, context)
  if (flipPairs) return { type: 'flippairs', activity: flipPairs }
  const puzzle = await sources.puzzle?.findByShareToken(token, context)
  if (puzzle) return { type: 'puzzle', activity: puzzle }
  const crossword = await sources.crossword.findByShareToken(token, context)
  if (crossword) return { type: 'crossword', activity: crossword }
  const wordSearch = await sources.wordSearch.findByShareToken(token, context)
  if (wordSearch) return { type: 'wordsearch', activity: wordSearch }
  const rankOrder = await sources.rankOrder.findByShareToken(token, context)
  if (rankOrder) return { type: 'rankorder', activity: rankOrder }
  const shortAnswer = await sources.shortAnswer.findByShareToken(token, context)
  if (shortAnswer) return { type: 'shortanswer', activity: shortAnswer }
  const missingLetters = await sources.missingLetters.findByShareToken(token, context)
  if (missingLetters) return { type: 'missingletters', activity: missingLetters }
  const combo = await sources.combo.findByShareToken(token, context)
  if (combo) return { type: 'combo', activity: combo }
  return null
}

// GET /play поверх отдельных источников: тест задаёт готовое задание, а не строку базы
export function makeGetPlayActivity({ imageUrl, shuffle, ...sources }: Sources & { imageUrl: PlayImageUrl; shuffle: PlayShuffle }) {
  return makeGetPlayActivityFromResolver({
    resolver: {
      async resolveForGet(token, context) {
        const entry = await findEntry(sources, token, context)
        return entry && { entry, originalType: entry.type }
      },
    },
    imageUrl,
    shuffle,
  })
}
