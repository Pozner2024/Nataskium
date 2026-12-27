import { hasNoUnsafeChars } from './textChars'
import { z } from './zod'

export const MAX_FOLDERS_PER_TEACHER = 50
export const MAX_FOLDER_NAME_LENGTH = 60

export const folderIdSchema = z.uuid()

export const folderInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_FOLDER_NAME_LENGTH)
    .refine((text) => hasNoUnsafeChars(text), 'Name contains invalid characters'),
})

export const folderSummarySchema = z.object({
  id: folderIdSchema,
  name: z.string(),
  quizCount: z.number().int().min(0),
})

export const folderListResponseSchema = z.object({
  folders: z.array(folderSummarySchema),
})

export const folderResponseSchema = z.object({
  folder: folderSummarySchema,
})

export const moveQuizToFolderSchema = z.object({
  folderId: folderIdSchema.nullable(),
})

export type FolderInput = z.infer<typeof folderInputSchema>
export type FolderSummary = z.infer<typeof folderSummarySchema>
export type FolderListResponse = z.infer<typeof folderListResponseSchema>
export type FolderResponse = z.infer<typeof folderResponseSchema>
export type MoveQuizToFolderInput = z.infer<typeof moveQuizToFolderSchema>
