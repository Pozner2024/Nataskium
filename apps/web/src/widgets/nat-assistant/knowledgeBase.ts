import { isHiddenAssistantRoute, stripLocalePrefix } from '@/shared/config'
import type { AssistantArticleConfig, AssistantContext, ResolvedAssistantArticle } from './types'

export { isHiddenAssistantRoute, stripLocalePrefix }

const TEACHER_NON_EDITOR_SEGMENTS = new Set(['', 'create', 'ai', 'settings', 'trash', 'plan', 'activities'])

const KEYWORD_MATCH_WEIGHT = 4
const TITLE_MATCH_WEIGHT = 3
const CHIP_MATCH_WEIGHT = 2
const CONTEXT_MATCH_BONUS = 1
const MIN_TOKEN_LENGTH = 4

export const ASSISTANT_ARTICLES: readonly AssistantArticleConfig[] = [
  { id: 'createActivity', contexts: ['home', 'teacher'] },
  { id: 'libraryTake', contexts: ['library'] },
  { id: 'gradingScale', contexts: ['editor', 'library', 'home'] },
  { id: 'shareLink', contexts: ['editor', 'teacher'] },
  { id: 'libraryVisibility', contexts: ['editor'] },
  { id: 'resultsPrivacy', contexts: ['editor', 'teacher', 'library', 'home'] },
  { id: 'activityReport', contexts: ['teacher'] },
  { id: 'switchTemplate', contexts: ['teacher'] },
  { id: 'folders', contexts: ['teacher'] },
  { id: 'trash', contexts: ['teacher'] },
  { id: 'authStudentNoAccount', contexts: ['auth'] },
  { id: 'authHowToSignIn', contexts: ['auth'] },
  { id: 'authForgotPassword', contexts: ['auth'] },
]

export function resolveAssistantContext(path: string): AssistantContext {
  const normalized = stripLocalePrefix(path)

  if (normalized === '/auth' || normalized.startsWith('/auth/')) return 'auth'
  if (normalized === '/library' || normalized.startsWith('/library/')) return 'library'

  if (normalized === '/teacher' || normalized.startsWith('/teacher/')) {
    const secondSegment = normalized.slice('/teacher'.length).replace(/^\/+/, '').split('/')[0] ?? ''
    return TEACHER_NON_EDITOR_SEGMENTS.has(secondSegment) ? 'teacher' : 'editor'
  }

  return 'home'
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= MIN_TOKEN_LENGTH)
}

export function parseKeywords(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => normalizeText(part))
    .filter(Boolean)
}

function scoreArticle(
  normalizedQuery: string,
  tokens: string[],
  article: ResolvedAssistantArticle,
  context: AssistantContext,
): number {
  const title = normalizeText(article.title)
  const chip = normalizeText(article.chip)
  const titleTokens = tokenize(title)
  const chipTokens = tokenize(chip)

  let score = 0
  let isRelevant = false

  if (normalizedQuery.length >= MIN_TOKEN_LENGTH) {
    if (title.includes(normalizedQuery)) score += TITLE_MATCH_WEIGHT * 2
    if (chip.includes(normalizedQuery)) score += CHIP_MATCH_WEIGHT * 2
    isRelevant = score > 0
  }

  for (const keyword of article.keywords) {
    if (keyword.includes(' ') && normalizedQuery.includes(keyword)) {
      score += KEYWORD_MATCH_WEIGHT
      isRelevant = true
    }
  }

  for (const token of tokens) {
    if (article.keywords.some((kw) => !kw.includes(' ') && token.startsWith(kw))) {
      score += KEYWORD_MATCH_WEIGHT
      isRelevant = true
    }
    if (titleTokens.some((word) => word.startsWith(token))) score += TITLE_MATCH_WEIGHT
    if (chipTokens.some((word) => word.startsWith(token))) score += CHIP_MATCH_WEIGHT
  }

  // Общие слова вроде «задание» есть почти в каждом заголовке: без ключевого слова вопрос уходит ИИ
  if (!isRelevant) return 0

  if (article.contexts.includes(context)) {
    score += CONTEXT_MATCH_BONUS
  }

  return score
}

export function findAssistantAnswer(
  query: string,
  articles: readonly ResolvedAssistantArticle[],
  context: AssistantContext,
): ResolvedAssistantArticle | null {
  const normalizedQuery = normalizeText(query)
  if (!normalizedQuery) return null

  const tokens = tokenize(normalizedQuery)
  let bestArticle: ResolvedAssistantArticle | null = null
  let bestScore = 0

  for (const article of articles) {
    const score = scoreArticle(normalizedQuery, tokens, article, context)
    if (score > bestScore) {
      bestScore = score
      bestArticle = article
    }
  }

  return bestArticle
}
