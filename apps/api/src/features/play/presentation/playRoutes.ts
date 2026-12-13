// Публичные маршруты ученика: без аккаунта, по shareToken, все под лимитом по IP.
// Тела запросов и ответов не логируются: ответы ученика нигде не сохраняются
import {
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
  playResolveCodeInputSchema,
  playShortAnswerCheckInputSchema,
  playShortAnswerFinishInputSchema,
  playTrueFalseCheckInputSchema,
  playTrueFalseFinishInputSchema,
  playWordSearchCheckInputSchema,
  playWordSearchFinishInputSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { readJsonBody } from '../../../shared/utils'

export const PLAY_ROUTES_BASE_PATH = '/api/play'

export type PlayRouterDeps = {
  resolveJoinCode: (ip: string, input: PlayResolveCodeInput) => Promise<PlayResolveCodeResponse>
  getPlayActivity: (shareToken: string) => Promise<PlayActivityResponse>
  checkAnswer: (shareToken: string, input: PlayCheckInput) => Promise<PlayCheckResponse>
  finishQuiz: (shareToken: string, input: PlayFinishInput) => Promise<PlayFinishResponse>
  finishMatching: (shareToken: string, input: PlayMatchingFinishInput) => Promise<PlayMatchingFinishResponse>
  checkTrueFalse: (shareToken: string, input: PlayTrueFalseCheckInput) => Promise<PlayTrueFalseCheckResponse>
  finishTrueFalse: (shareToken: string, input: PlayTrueFalseFinishInput) => Promise<PlayTrueFalseFinishResponse>
  finishFillBlanks: (shareToken: string, input: PlayFillBlanksFinishInput) => Promise<PlayFillBlanksFinishResponse>
  finishGroupSort: (shareToken: string, input: PlayGroupSortFinishInput) => Promise<PlayGroupSortFinishResponse>
  checkAnagram: (shareToken: string, input: PlayAnagramCheckInput) => Promise<PlayAnagramCheckResponse>
  finishAnagram: (shareToken: string, input: PlayAnagramFinishInput) => Promise<PlayAnagramFinishResponse>
  checkCrossword: (shareToken: string, input: PlayCrosswordCheckInput) => Promise<PlayCrosswordCheckResponse>
  finishCrossword: (shareToken: string, input: PlayCrosswordFinishInput) => Promise<PlayCrosswordFinishResponse>
  checkWordSearch: (shareToken: string, input: PlayWordSearchCheckInput) => Promise<PlayWordSearchCheckResponse>
  finishWordSearch: (shareToken: string, input: PlayWordSearchFinishInput) => Promise<PlayWordSearchFinishResponse>
  checkRankOrder: (shareToken: string, input: PlayRankOrderCheckInput) => Promise<PlayRankOrderCheckResponse>
  checkShortAnswer: (shareToken: string, input: PlayShortAnswerCheckInput) => Promise<PlayShortAnswerCheckResponse>
  finishShortAnswer: (shareToken: string, input: PlayShortAnswerFinishInput) => Promise<PlayShortAnswerFinishResponse>
  checkMissingLetters: (shareToken: string, input: PlayMissingLettersCheckInput) => Promise<PlayMissingLettersCheckResponse>
  finishMissingLetters: (shareToken: string, input: PlayMissingLettersFinishInput) => Promise<PlayMissingLettersFinishResponse>
  checkCombo: (shareToken: string, input: PlayComboCheckInput) => Promise<PlayComboCheckResponse>
  finishCombo: (shareToken: string, input: PlayComboFinishInput) => Promise<PlayComboFinishResponse>
  clientIp: (c: Context) => string
  limiters: { get: RateLimiter; check: RateLimiter; finish: RateLimiter; resolve: RateLimiter }
}

export function makePlayRouter(deps: PlayRouterDeps) {
  const router = new Hono()
  const byIp = deps.clientIp

  // До /:shareToken, чтобы маршрут не конфликтовал с параметризованными путями; POST, чтобы код не попадал в URL-логи
  router.post('/resolve-code', deps.limiters.resolve.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playResolveCodeInputSchema)
    return c.json(await deps.resolveJoinCode(byIp(c), input))
  })

  router.get('/:shareToken', deps.limiters.get.middleware(byIp), async (c) =>
    c.json(await deps.getPlayActivity(c.req.param('shareToken'))),
  )

  router.post('/:shareToken/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playCheckInputSchema)
    return c.json(await deps.checkAnswer(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playFinishInputSchema)
    return c.json(await deps.finishQuiz(c.req.param('shareToken'), input))
  })

  // Отдельный путь, а не общий /finish: у викторины [] — валидный ответ, union-тело было бы неоднозначным (ADR-0013).
  // Тот же лимитер finish: бюджет на IP общий
  router.post('/:shareToken/matching/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playMatchingFinishInputSchema)
    return c.json(await deps.finishMatching(c.req.param('shareToken'), input))
  })

  // Свои пути, как у сопоставления; лимитеры те же: бюджет на IP общий
  router.post('/:shareToken/true-false/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playTrueFalseCheckInputSchema)
    return c.json(await deps.checkTrueFalse(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/true-false/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playTrueFalseFinishInputSchema)
    return c.json(await deps.finishTrueFalse(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/fill-blanks/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playFillBlanksFinishInputSchema)
    return c.json(await deps.finishFillBlanks(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/group-sort/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playGroupSortFinishInputSchema)
    return c.json(await deps.finishGroupSort(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/anagram/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playAnagramCheckInputSchema)
    return c.json(await deps.checkAnagram(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/anagram/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playAnagramFinishInputSchema)
    return c.json(await deps.finishAnagram(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/crossword/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playCrosswordCheckInputSchema)
    return c.json(await deps.checkCrossword(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/crossword/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playCrosswordFinishInputSchema)
    return c.json(await deps.finishCrossword(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/word-search/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playWordSearchCheckInputSchema)
    return c.json(await deps.checkWordSearch(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/word-search/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playWordSearchFinishInputSchema)
    return c.json(await deps.finishWordSearch(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/rank-order/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playRankOrderCheckInputSchema)
    return c.json(await deps.checkRankOrder(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/short-answer/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playShortAnswerCheckInputSchema)
    return c.json(await deps.checkShortAnswer(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/short-answer/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playShortAnswerFinishInputSchema)
    return c.json(await deps.finishShortAnswer(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/missing-letters/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playMissingLettersCheckInputSchema)
    return c.json(await deps.checkMissingLetters(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/missing-letters/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playMissingLettersFinishInputSchema)
    return c.json(await deps.finishMissingLetters(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/combo/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playComboCheckInputSchema)
    return c.json(await deps.checkCombo(c.req.param('shareToken'), input))
  })

  router.post('/:shareToken/combo/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playComboFinishInputSchema)
    return c.json(await deps.finishCombo(c.req.param('shareToken'), input))
  })

  return router
}
