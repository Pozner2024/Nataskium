// Публичные маршруты ученика: без аккаунта, по shareToken, все под лимитом по IP.
// Тела запросов и ответов не логируются: ответы ученика нигде не сохраняются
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
  type PlayResolveCodeInput,
  type PlayResolveCodeResponse,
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
  playResolveCodeInputSchema,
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
import type { PlaySwitchContext } from '../types'

export const PLAY_ROUTES_BASE_PATH = '/api/play'

const passThrough: MiddlewareHandler = (_c, next) => next()

function readTemplateQuery(c: Context): ActivityKind | undefined {
  const raw = c.req.query('template')
  if (raw === undefined || raw === '') return undefined
  const parsed = activityKindSchema.safeParse(raw)
  if (!parsed.success) throw new ValidationError([{ path: ['template'], message: 'Invalid template' }])
  return parsed.data
}

function readPlayContext(c: Context): PlaySwitchContext | undefined {
  const template = readTemplateQuery(c)
  const requesterTeacherId = c.get('optionalTeacherId')
  if (template === undefined && requesterTeacherId === undefined) return undefined
  return {
    ...(template !== undefined ? { template } : {}),
    ...(requesterTeacherId !== undefined ? { requesterTeacherId } : {}),
  }
}

export type PlayRouterDeps = {
  resolveJoinCode: (ip: string, input: PlayResolveCodeInput) => Promise<PlayResolveCodeResponse>
  getPlayActivity: (shareToken: string, context?: PlaySwitchContext) => Promise<PlayActivityResponse>
  checkAnswer: (shareToken: string, input: PlayCheckInput, context?: PlaySwitchContext) => Promise<PlayCheckResponse>
  finishQuiz: (shareToken: string, input: PlayFinishInput, context?: PlaySwitchContext) => Promise<PlayFinishResponse>
  finishMatching: (shareToken: string, input: PlayMatchingFinishInput, context?: PlaySwitchContext) => Promise<PlayMatchingFinishResponse>
  checkTrueFalse: (shareToken: string, input: PlayTrueFalseCheckInput, context?: PlaySwitchContext) => Promise<PlayTrueFalseCheckResponse>
  finishTrueFalse: (shareToken: string, input: PlayTrueFalseFinishInput, context?: PlaySwitchContext) => Promise<PlayTrueFalseFinishResponse>
  finishFillBlanks: (shareToken: string, input: PlayFillBlanksFinishInput, context?: PlaySwitchContext) => Promise<PlayFillBlanksFinishResponse>
  finishGroupSort: (shareToken: string, input: PlayGroupSortFinishInput, context?: PlaySwitchContext) => Promise<PlayGroupSortFinishResponse>
  checkAnagram: (shareToken: string, input: PlayAnagramCheckInput, context?: PlaySwitchContext) => Promise<PlayAnagramCheckResponse>
  finishAnagram: (shareToken: string, input: PlayAnagramFinishInput, context?: PlaySwitchContext) => Promise<PlayAnagramFinishResponse>
  checkCrossword: (shareToken: string, input: PlayCrosswordCheckInput, context?: PlaySwitchContext) => Promise<PlayCrosswordCheckResponse>
  finishCrossword: (shareToken: string, input: PlayCrosswordFinishInput, context?: PlaySwitchContext) => Promise<PlayCrosswordFinishResponse>
  checkWordSearch: (shareToken: string, input: PlayWordSearchCheckInput, context?: PlaySwitchContext) => Promise<PlayWordSearchCheckResponse>
  finishWordSearch: (shareToken: string, input: PlayWordSearchFinishInput, context?: PlaySwitchContext) => Promise<PlayWordSearchFinishResponse>
  checkRankOrder: (shareToken: string, input: PlayRankOrderCheckInput, context?: PlaySwitchContext) => Promise<PlayRankOrderCheckResponse>
  finishRankOrder: (shareToken: string, input: PlayRankOrderFinishInput, context?: PlaySwitchContext) => Promise<PlayRankOrderFinishResponse>
  checkShortAnswer: (shareToken: string, input: PlayShortAnswerCheckInput, context?: PlaySwitchContext) => Promise<PlayShortAnswerCheckResponse>
  finishShortAnswer: (shareToken: string, input: PlayShortAnswerFinishInput, context?: PlaySwitchContext) => Promise<PlayShortAnswerFinishResponse>
  checkMissingLetters: (shareToken: string, input: PlayMissingLettersCheckInput, context?: PlaySwitchContext) => Promise<PlayMissingLettersCheckResponse>
  finishMissingLetters: (shareToken: string, input: PlayMissingLettersFinishInput, context?: PlaySwitchContext) => Promise<PlayMissingLettersFinishResponse>
  checkCombo: (shareToken: string, input: PlayComboCheckInput, context?: PlaySwitchContext) => Promise<PlayComboCheckResponse>
  finishCombo: (shareToken: string, input: PlayComboFinishInput, context?: PlaySwitchContext) => Promise<PlayComboFinishResponse>
  optionalAuth?: MiddlewareHandler
  clientIp: (c: Context) => string
  limiters: { get: RateLimiter; check: RateLimiter; finish: RateLimiter; resolve: RateLimiter }
}

export function makePlayRouter(deps: PlayRouterDeps) {
  const router = new Hono()
  const byIp = deps.clientIp
  const optionalAuth = deps.optionalAuth ?? passThrough

  // Ответ зависит от входа: гостю и учителю по одному адресу отдаётся разное
  router.use(async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    await next()
  })

  // До /:shareToken, чтобы маршрут не конфликтовал с параметризованными путями; POST, чтобы код не попадал в URL-логи
  router.post('/resolve-code', deps.limiters.resolve.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playResolveCodeInputSchema)
    return c.json(await deps.resolveJoinCode(byIp(c), input))
  })

  router.get('/:shareToken', deps.limiters.get.middleware(byIp), optionalAuth, async (c) =>
    c.json(await deps.getPlayActivity(c.req.param('shareToken'), readPlayContext(c))),
  )

  router.post('/:shareToken/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playCheckInputSchema)
    return c.json(await deps.checkAnswer(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playFinishInputSchema)
    return c.json(await deps.finishQuiz(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  // Отдельный путь, а не общий /finish: у викторины [] — валидный ответ, union-тело было бы неоднозначным (ADR-0013).
  // Тот же лимитер finish: бюджет на IP общий
  router.post('/:shareToken/matching/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playMatchingFinishInputSchema)
    return c.json(await deps.finishMatching(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  // Свои пути, как у сопоставления; лимитеры те же: бюджет на IP общий
  router.post('/:shareToken/true-false/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playTrueFalseCheckInputSchema)
    return c.json(await deps.checkTrueFalse(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/true-false/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playTrueFalseFinishInputSchema)
    return c.json(await deps.finishTrueFalse(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/fill-blanks/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playFillBlanksFinishInputSchema)
    return c.json(await deps.finishFillBlanks(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/group-sort/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playGroupSortFinishInputSchema)
    return c.json(await deps.finishGroupSort(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/anagram/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playAnagramCheckInputSchema)
    return c.json(await deps.checkAnagram(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/anagram/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playAnagramFinishInputSchema)
    return c.json(await deps.finishAnagram(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/crossword/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playCrosswordCheckInputSchema)
    return c.json(await deps.checkCrossword(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/crossword/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playCrosswordFinishInputSchema)
    return c.json(await deps.finishCrossword(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/word-search/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playWordSearchCheckInputSchema)
    return c.json(await deps.checkWordSearch(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/word-search/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playWordSearchFinishInputSchema)
    return c.json(await deps.finishWordSearch(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/rank-order/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playRankOrderCheckInputSchema)
    return c.json(await deps.checkRankOrder(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/rank-order/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playRankOrderFinishInputSchema)
    return c.json(await deps.finishRankOrder(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/short-answer/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playShortAnswerCheckInputSchema)
    return c.json(await deps.checkShortAnswer(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/short-answer/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playShortAnswerFinishInputSchema)
    return c.json(await deps.finishShortAnswer(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/missing-letters/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playMissingLettersCheckInputSchema)
    return c.json(await deps.checkMissingLetters(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/missing-letters/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playMissingLettersFinishInputSchema)
    return c.json(await deps.finishMissingLetters(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/combo/check', deps.limiters.check.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playComboCheckInputSchema)
    return c.json(await deps.checkCombo(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  router.post('/:shareToken/combo/finish', deps.limiters.finish.middleware(byIp), optionalAuth, async (c) => {
    const input = await readJsonBody(c, playComboFinishInputSchema)
    return c.json(await deps.finishCombo(c.req.param('shareToken'), input, readPlayContext(c)))
  })

  return router
}
