import type {
  ActivityKind,
  AnagramInput,
  CrosswordInput,
  FillBlanksInput,
  FlipPairsInput,
  GroupSortInput,
  MatchingInput,
  MissingLettersInput,
  QuizInput,
  ShortAnswerInput,
  TrueFalseInput,
  WordSearchInput,
} from '@nataskium/shared/schemas'
import type { ConvertedActivity } from '@nataskium/shared/template-switch'
import { UnauthorizedError } from '../errors'
import { createCopyWithImages, type ActivityImageCopyDeps } from './copyActivityImages'
import { assertNever } from '../utils'

type ActivityCopyCreator<Input> = (
  teacherId: string,
  input: Input,
  options: { isPublic: boolean; folderId?: string },
) => Promise<{ id: string }>

type CopyFolder = {
  id: string
  isStillOwned: () => Promise<boolean>
}

export type ActivityCopyCreators = {
  createQuiz: ActivityCopyCreator<QuizInput>
  createMatching: ActivityCopyCreator<MatchingInput>
  createTrueFalse: ActivityCopyCreator<TrueFalseInput>
  createFillBlanks: ActivityCopyCreator<FillBlanksInput>
  createGroupSort: ActivityCopyCreator<GroupSortInput>
  createAnagram: ActivityCopyCreator<AnagramInput>
  createFlipPairs: ActivityCopyCreator<FlipPairsInput>
  createCrossword: ActivityCopyCreator<CrosswordInput>
  createWordSearch: ActivityCopyCreator<WordSearchInput>
  createShortAnswer: ActivityCopyCreator<ShortAnswerInput>
  createMissingLetters: ActivityCopyCreator<MissingLettersInput>
}

export type CreateConvertedCopyDeps = ActivityCopyCreators & ActivityImageCopyDeps

export async function createConvertedActivityCopy(
  deps: CreateConvertedCopyDeps,
  teacherId: string,
  converted: ConvertedActivity,
  folder?: CopyFolder,
): Promise<{ quizId: string; type: ActivityKind }> {
  const options = { isPublic: false, ...(folder ? { folderId: folder.id } : {}) }

  async function create<Input>(creator: ActivityCopyCreator<Input>, input: Input): Promise<{ id: string }> {
    try {
      return await creator(teacherId, input, options)
    } catch (error) {
      // Неудачная вставка уже откатилась. Картинки остаются подготовленными для одной попытки без папки.
      if (!(error instanceof UnauthorizedError) || !folder || await folder.isStillOwned()) throw error
      return creator(teacherId, input, { isPublic: false })
    }
  }

  switch (converted.type) {
    case 'quiz': {
      const created = await createCopyWithImages(deps, teacherId, converted.type, converted.input, (input) =>
        create(deps.createQuiz, input),
      )
      return { quizId: created.id, type: 'quiz' }
    }
    case 'matching': {
      const created = await create(deps.createMatching, converted.input)
      return { quizId: created.id, type: 'matching' }
    }
    case 'truefalse': {
      const created = await create(deps.createTrueFalse, converted.input)
      return { quizId: created.id, type: 'truefalse' }
    }
    case 'fillblanks': {
      const created = await create(deps.createFillBlanks, converted.input)
      return { quizId: created.id, type: 'fillblanks' }
    }
    case 'groupsort': {
      const created = await create(deps.createGroupSort, converted.input)
      return { quizId: created.id, type: 'groupsort' }
    }
    case 'anagram': {
      const created = await create(deps.createAnagram, converted.input)
      return { quizId: created.id, type: 'anagram' }
    }
    case 'flippairs': {
      const created = await createCopyWithImages(deps, teacherId, converted.type, converted.input, (input) =>
        create(deps.createFlipPairs, input),
      )
      return { quizId: created.id, type: 'flippairs' }
    }
    case 'crossword': {
      const created = await create(deps.createCrossword, converted.input)
      return { quizId: created.id, type: 'crossword' }
    }
    case 'wordsearch': {
      const created = await create(deps.createWordSearch, converted.input)
      return { quizId: created.id, type: 'wordsearch' }
    }
    case 'shortanswer': {
      const created = await createCopyWithImages(deps, teacherId, converted.type, converted.input, (input) =>
        create(deps.createShortAnswer, input),
      )
      return { quizId: created.id, type: 'shortanswer' }
    }
    case 'missingletters': {
      const created = await createCopyWithImages(deps, teacherId, converted.type, converted.input, (input) =>
        create(deps.createMissingLetters, input),
      )
      return { quizId: created.id, type: 'missingletters' }
    }
    default:
      return assertNever(converted)
  }
}
