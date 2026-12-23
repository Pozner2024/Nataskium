import type { AssistantContext } from '@nataskium/shared/schemas'

export type { AssistantContext }

export type AssistantArticleId =
  | 'gradingScale'
  | 'shareLink'
  | 'resultsPrivacy'
  | 'createActivity'
  | 'libraryTake'
  | 'libraryVisibility'
  | 'activityReport'
  | 'switchTemplate'
  | 'folders'
  | 'trash'
  | 'authStudentNoAccount'
  | 'authHowToSignIn'
  | 'authForgotPassword'

export interface AssistantArticleConfig {
  id: AssistantArticleId
  contexts: readonly AssistantContext[]
}

export interface ResolvedAssistantArticle {
  id: AssistantArticleId
  contexts: readonly AssistantContext[]
  chip: string
  title: string
  answer: string
  keywords: string[]
}

export interface AssistantMessage {
  id: number
  sender: 'user' | 'bot'
  title?: string
  text: string
}
