// Игра из библиотеки по публичному номеру (ADR-0019): те же маршруты, тела и ответы, что у /api/play.
// shareToken находится на сервере на каждом запросе и клиенту не отдаётся. Фича play сюда не импортируется:
// её use-cases приходят через deps из app.ts. Тела запросов и номера не логируются
import {
  type ActivityKind,
  type PlayActivityResponse,
  type PlayAnagramCheckInput,
  type PlayAnagramCheckResponse,
  type PlayAnagramFinishInput,
  type PlayAnagramFinishResponse,
  type PlayCheckInput,
  type PlayCheckResponse,
  type PlayComboCheckInput,
  type PlayComboCheckResponse,
  type PlayComboFinishInput,
  type PlayComboFinishResponse,
  type PlayCrosswordCheckInput,
  type PlayCrosswordCheckResponse,
  type PlayCrosswordFinishInput,
  type PlayCrosswordFinishResponse,
  type PlayFillBlanksFinishInput,
  type PlayFillBlanksFinishResponse,
  type PlayFinishInput,
  type PlayFinishResponse,
  type PlayGroupSortFinishInput,
  type PlayGroupSortFinishResponse,
  type PlayMatchingFinishInput,
  type PlayMatchingFinishResponse,
  type PlayMissingLettersCheckInput,
  type PlayMissingLettersCheckResponse,
  type PlayMissingLettersFinishInput,
  type PlayMissingLettersFinishResponse,
  type PlayRankOrderCheckInput,
  type PlayRankOrderCheckResponse,
  type PlayRankOrderFinishInput,
  type PlayRankOrderFinishResponse,
  type PlayShortAnswerCheckInput,
  type PlayShortAnswerCheckResponse,
  type PlayShortAnswerFinishInput,
  type PlayShortAnswerFinishResponse,
  type PlayTrueFalseCheckInput,
  type PlayTrueFalseCheckResponse,
  type PlayTrueFalseFinishInput,
  type PlayTrueFalseFinishResponse,
  type PlayWordSearchCheckInput,
  type PlayWordSearchCheckResponse,
  type PlayWordSearchFinishInput,
  type PlayWordSearchFinishResponse,
  activityKindSchema,
  playAnagramCheckInputSchema,
  playAnagramFinishInputSchema,
  playCheckInputSchema,
  playComboCheckInputSchema,
  playComboFinishInputSchema,
  playCrosswordCheckInputSchema,
  playCrosswordFinishInputSchema,
  playFillBlanksFinishInputSchema,
  playFinishInputSchema,
  playGroupSortFinishInputSchema,
  playMatchingFinishInputSchema,
  playMissingLettersCheckInputSchema,
  playMissingLettersFinishInputSchema,
  playRankOrderCheckInputSchema,
  playRankOrderFinishInputSchema,
  playShortAnswerCheckInputSchema,
  playShortAnswerFinishInputSchema,
  playTrueFalseCheckInputSchema,
  playTrueFalseFinishInputSchema,
  playWordSearchCheckInputSchema,
  playWordSearchFinishInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { ValidationError } from '../../../shared/errors'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'
import { libraryPlayNotFound } from '../application/libraryErrors'
import { parseLibraryNumber } from './parseLibraryNumber'

export const LIBRARY_PLAY_ROUTES_BASE_PATH = '/api/library/play'

type LibraryPlayContext = { template?: ActivityKind; requesterTeacherId?: string }

const passThrough: MiddlewareHandler = (_c, next) => next()

function readTemplateQuery(c: Context): ActivityKind | undefined {
  const raw = c.req.query('template')
  if (raw === undefined || raw === '') return undefined
  const parsed = activityKindSchema.safeParse(raw)
  if (!parsed.success) throw new ValidationError([{ path: ['template'], message: 'Invalid template' }])
  return parsed.data
}

function readLibraryPlayContext(c: Context): LibraryPlayContext | undefined {
  const template = readTemplateQuery(c)
  const requesterTeacherId = c.get('optionalTeacherId')
  if (template === undefined && requesterTeacherId === undefined) return undefined
  return {
    ...(template !== undefined ? { template } : {}),
    ...(requesterTeacherId !== undefined ? { requesterTeacherId } : {}),
  }
}

// Функции игры — с той же сигнатурой, что в PlayRouterDeps: первым аргументом shareToken
export type LibraryPlayRouterDeps = {
  findShareToken: (number: number) => Promise<string>
  getPlayActivity: (shareToken: string, context?: LibraryPlayContext) => Promise<PlayActivityResponse>
  checkAnswer: (shareToken: string, input: PlayCheckInput, context?: LibraryPlayContext) => Promise<PlayCheckResponse>
  finishQuiz: (shareToken: string, input: PlayFinishInput, context?: LibraryPlayContext) => Promise<PlayFinishResponse>
  finishMatching: (shareToken: string, input: PlayMatchingFinishInput, context?: LibraryPlayContext) => Promise<PlayMatchingFinishResponse>
  checkTrueFalse: (shareToken: string, input: PlayTrueFalseCheckInput, context?: LibraryPlayContext) => Promise<PlayTrueFalseCheckResponse>
  finishTrueFalse: (shareToken: string, input: PlayTrueFalseFinishInput, context?: LibraryPlayContext) => Promise<PlayTrueFalseFinishResponse>
  finishFillBlanks: (shareToken: string, input: PlayFillBlanksFinishInput, context?: LibraryPlayContext) => Promise<PlayFillBlanksFinishResponse>
  finishGroupSort: (shareToken: string, input: PlayGroupSortFinishInput, context?: LibraryPlayContext) => Promise<PlayGroupSortFinishResponse>
  checkAnagram: (shareToken: string, input: PlayAnagramCheckInput, context?: LibraryPlayContext) => Promise<PlayAnagramCheckResponse>
  finishAnagram: (shareToken: string, input: PlayAnagramFinishInput, context?: LibraryPlayContext) => Promise<PlayAnagramFinishResponse>
  checkCrossword: (shareToken: string, input: PlayCrosswordCheckInput, context?: LibraryPlayContext) => Promise<PlayCrosswordCheckResponse>
  finishCrossword: (shareToken: string, input: PlayCrosswordFinishInput, context?: LibraryPlayContext) => Promise<PlayCrosswordFinishResponse>
  checkWordSearch: (shareToken: string, input: PlayWordSearchCheckInput, context?: LibraryPlayContext) => Promise<PlayWordSearchCheckResponse>
  finishWordSearch: (shareToken: string, input: PlayWordSearchFinishInput, context?: LibraryPlayContext) => Promise<PlayWordSearchFinishResponse>
  checkRankOrder: (shareToken: string, input: PlayRankOrderCheckInput, context?: LibraryPlayContext) => Promise<PlayRankOrderCheckResponse>
  finishRankOrder: (shareToken: string, input: PlayRankOrderFinishInput, context?: LibraryPlayContext) => Promise<PlayRankOrderFinishResponse>
  checkShortAnswer: (shareToken: string, input: PlayShortAnswerCheckInput, context?: LibraryPlayContext) => Promise<PlayShortAnswerCheckResponse>
  finishShortAnswer: (shareToken: string, input: PlayShortAnswerFinishInput, context?: LibraryPlayContext) => Promise<PlayShortAnswerFinishResponse>
  checkMissingLetters: (shareToken: string, input: PlayMissingLettersCheckInput, context?: LibraryPlayContext) => Promise<PlayMissingLettersCheckResponse>
  finishMissingLetters: (shareToken: string, input: PlayMissingLettersFinishInput, context?: LibraryPlayContext) => Promise<PlayMissingLettersFinishResponse>
  checkCombo: (shareToken: string, input: PlayComboCheckInput, context?: LibraryPlayContext) => Promise<PlayComboCheckResponse>
  finishCombo: (shareToken: string, input: PlayComboFinishInput, context?: LibraryPlayContext) => Promise<PlayComboFinishResponse>
  // Вошедшему учителю доступны все форматы, гостю — без тех, что показывают скрытые ответы
  optionalAuth?: MiddlewareHandler
  clientIp: (c: Context) => string
  // Те же экземпляры, что у /api/play: бюджет на IP общий
  limiters: { get: RateLimiter; check: RateLimiter; finish: RateLimiter }
}

export function makeLibraryPlayRouter(deps: LibraryPlayRouterDeps) {
  const router = new Hono()
  const byIp = deps.clientIp
  const optionalAuth = deps.optionalAuth ?? passThrough
  // Номер разбирается после тела: невалидное тело — 400, как у /api/play
  const shareTokenOf = (c: Context) => deps.findShareToken(parseLibraryNumber(c.req.param('number') ?? '', libraryPlayNotFound))
  const withContext = <TInput, TResult>(
    fn: (shareToken: string, input: TInput, context?: LibraryPlayContext) => Promise<TResult>,
    token: string,
    input: TInput,
    context: LibraryPlayContext | undefined,
  ) => (context ? fn(token, input, context) : fn(token, input))

  // Ответ зависит от входа: гостю и учителю по одному адресу отдаётся разное
  router.use(async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    await next()
  })

  router.get('/:number', deps.limiters.get.middleware(byIp), optionalAuth, async (c) => {
    const context = readLibraryPlayContext(c)
    const token = await shareTokenOf(c)
    return c.json(await (context ? deps.getPlayActivity(token, context) : deps.getPlayActivity(token)))
  })

  router.post('/:number/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playCheckInputSchema)
    return c.json(await withContext(deps.checkAnswer, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playFinishInputSchema)
    return c.json(await withContext(deps.finishQuiz, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/matching/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playMatchingFinishInputSchema)
    return c.json(await withContext(deps.finishMatching, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/true-false/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playTrueFalseCheckInputSchema)
    return c.json(await withContext(deps.checkTrueFalse, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/true-false/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playTrueFalseFinishInputSchema)
    return c.json(await withContext(deps.finishTrueFalse, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/fill-blanks/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playFillBlanksFinishInputSchema)
    return c.json(await withContext(deps.finishFillBlanks, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/group-sort/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playGroupSortFinishInputSchema)
    return c.json(await withContext(deps.finishGroupSort, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/anagram/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playAnagramCheckInputSchema)
    return c.json(await withContext(deps.checkAnagram, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/anagram/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playAnagramFinishInputSchema)
    return c.json(await withContext(deps.finishAnagram, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/crossword/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playCrosswordCheckInputSchema)
    return c.json(await withContext(deps.checkCrossword, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/crossword/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playCrosswordFinishInputSchema)
    return c.json(await withContext(deps.finishCrossword, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/word-search/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playWordSearchCheckInputSchema)
    return c.json(await withContext(deps.checkWordSearch, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/word-search/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playWordSearchFinishInputSchema)
    return c.json(await withContext(deps.finishWordSearch, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/rank-order/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playRankOrderCheckInputSchema)
    return c.json(await withContext(deps.checkRankOrder, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/rank-order/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playRankOrderFinishInputSchema)
    return c.json(await withContext(deps.finishRankOrder, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/short-answer/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playShortAnswerCheckInputSchema)
    return c.json(await withContext(deps.checkShortAnswer, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/short-answer/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playShortAnswerFinishInputSchema)
    return c.json(await withContext(deps.finishShortAnswer, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/missing-letters/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playMissingLettersCheckInputSchema)
    return c.json(await withContext(deps.checkMissingLetters, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/missing-letters/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playMissingLettersFinishInputSchema)
    return c.json(await withContext(deps.finishMissingLetters, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/combo/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playComboCheckInputSchema)
    return c.json(await withContext(deps.checkCombo, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  router.post('/:number/combo/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playComboFinishInputSchema)
    return c.json(await withContext(deps.finishCombo, await shareTokenOf(c), input, readLibraryPlayContext(c)))
  })

  return router
}
