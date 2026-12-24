import type { ComboInput } from '@nataskium/shared/schemas'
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
import type { ComboRepository, ComboWriteDeps } from '../types'
import { collectComboImageIds } from './comboImages'

export type CreateComboDeps = ComboWriteDeps & ActivityCodeGenerators
export type CreateComboOptions = CreateActivityOptions

export const comboErrors = activityErrors({ notFound: 'Activity not found', limitReached: 'Quiz limit reached' })

const imageActivity = ({ combo, transaction, imageFiles }: ComboWriteDeps): ImageActivityDeps<ComboInput> => ({
  repository: combo,
  transaction: (work) => transaction((tx) => work({ repository: tx.combo, images: tx.images })),
  imageFiles,
  errors: comboErrors,
  imageIdsOf: (input) => collectComboImageIds(input, imageFiles),
  label: 'Combo',
})

export const makeCreateCombo = ({ generateShareToken, generateJoinCode, ...deps }: CreateComboDeps) =>
  makeCreateImageActivity({ ...imageActivity(deps), generateShareToken, generateJoinCode })
export const makeGetCombo = ({ combo }: { combo: ComboRepository }) => makeGetActivity({ repository: combo, errors: comboErrors })
export const makeUpdateCombo = (deps: ComboWriteDeps) => makeUpdateImageActivity(imageActivity(deps))
export const makeDeleteCombo =
  ({ transaction }: Omit<ComboWriteDeps, 'combo'>) =>
  (teacherId: string, id: string): Promise<void> =>
    transaction(({ combo }) => makeDeleteActivity({ repository: combo, errors: comboErrors })(teacherId, id))
