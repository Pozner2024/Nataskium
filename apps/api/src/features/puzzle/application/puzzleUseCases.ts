import type { PuzzleInput } from '@nataskium/shared/schemas'
import {
  type ActivityCodeGenerators,
  type CreateActivityOptions,
  type ImageActivityDeps,
  activityErrors,
  makeCreateImageActivity,
  makeDeleteActivity,
  makeGetActivity,
  makeUpdateImageActivity,
} from '../../../shared/application'
import type { PuzzleRepository, PuzzleWriteDeps } from '../types'

export type CreatePuzzleDeps = PuzzleWriteDeps & ActivityCodeGenerators
export type CreatePuzzleOptions = CreateActivityOptions

export const puzzleErrors = activityErrors({ notFound: 'Activity not found', limitReached: 'Quiz limit reached' })

const imageActivity = ({ puzzle, transaction, imageFiles }: PuzzleWriteDeps): ImageActivityDeps<PuzzleInput> => ({
  repository: puzzle,
  transaction: (work) => transaction((tx) => work({ repository: tx.puzzle, images: tx.images })),
  imageFiles,
  errors: puzzleErrors,
  imageIdsOf: (input) => [input.content.imageId],
  label: 'Puzzle',
})

export const makeCreatePuzzle = ({ generateShareToken, generateJoinCode, ...deps }: CreatePuzzleDeps) =>
  makeCreateImageActivity({ ...imageActivity(deps), generateShareToken, generateJoinCode })
export const makeGetPuzzle = (puzzle: PuzzleRepository) => makeGetActivity({ repository: puzzle, errors: puzzleErrors })
export const makeUpdatePuzzle = (deps: PuzzleWriteDeps) => makeUpdateImageActivity(imageActivity(deps))
export const makeDeletePuzzle = (puzzle: PuzzleRepository) => makeDeleteActivity({ repository: puzzle, errors: puzzleErrors })
