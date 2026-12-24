import { type PuzzleInput, type PuzzleResponse, puzzleInputSchema } from '@nataskium/shared/schemas'
import { type ImageUrl, imageStorageUnavailable } from '../../../shared/application'
import { type ActivityRouterAccess, activityResponseUngraded, makeActivityRouter } from '../../../shared/presentation'
import { puzzleErrors } from '../application/puzzleUseCases'
import type { StoredPuzzle } from '../types'

export const PUZZLE_ROUTES_BASE_PATH = '/api/puzzles'

export type PuzzleRouterDeps = ActivityRouterAccess & {
  getPuzzle: (teacherId: string, id: string) => Promise<StoredPuzzle>
  createPuzzle: (teacherId: string, input: PuzzleInput) => Promise<StoredPuzzle>
  updatePuzzle: (teacherId: string, id: string, input: PuzzleInput, expectedRevision?: Date) => Promise<StoredPuzzle>
  deletePuzzle: (teacherId: string, id: string) => Promise<void>
  imageUrl: ImageUrl
}

function toPuzzleResponse(activity: StoredPuzzle, imageUrl: ImageUrl): PuzzleResponse {
  const url = imageUrl(activity.content.imageId)
  if (url === null) throw imageStorageUnavailable()
  return {
    ...activityResponseUngraded(activity),
    content: activity.content,
    imageUrl: url,
  }
}

export function makePuzzleRouter({ getPuzzle, createPuzzle, updatePuzzle, deletePuzzle, imageUrl, ...access }: PuzzleRouterDeps) {
  return makeActivityRouter({
    ...access,
    get: getPuzzle,
    create: createPuzzle,
    update: updatePuzzle,
    remove: deletePuzzle,
    inputSchema: puzzleInputSchema,
    notFound: puzzleErrors.notFound,
    toResponse: (activity) => toPuzzleResponse(activity, imageUrl),
  })
}
