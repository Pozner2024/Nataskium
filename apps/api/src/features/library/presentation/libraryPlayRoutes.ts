// Игра из библиотеки по публичному номеру (ADR-0019): те же маршруты, тела и ответы, что у /api/play.
// shareToken находится на сервере на каждом запросе и клиенту не отдаётся. Фича play сюда не импортируется:
// её use-cases приходят через deps из app.ts. Тела запросов и номера не логируются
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
import { libraryPlayNotFound } from '../application/libraryErrors'
import { parseLibraryNumber } from './parseLibraryNumber'

export const LIBRARY_PLAY_ROUTES_BASE_PATH = '/api/library/play'

// Функции игры — с той же сигнатурой, что в PlayRouterDeps: первым аргументом shareToken
export type LibraryPlayRouterDeps = {
  findShareToken: (number: number) => Promise<string>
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
  // Те же экземпляры, что у /api/play: бюджет на IP общий
  limiters: { get: RateLimiter; check: RateLimiter; finish: RateLimiter }
}

export function makeLibraryPlayRouter(deps: LibraryPlayRouterDeps) {
  const router = new Hono()
  const byIp = deps.clientIp
  // Номер разбирается после тела: невалидное тело — 400, как у /api/play
  const shareTokenOf = (c: Context) => deps.findShareToken(parseLibraryNumber(c.req.param('number') ?? '', libraryPlayNotFound))

  router.get('/:number', deps.limiters.get.middleware(byIp), async (c) => c.json(await deps.getPlayActivity(await shareTokenOf(c))))

  router.post('/:number/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playCheckInputSchema)
    return c.json(await deps.checkAnswer(await shareTokenOf(c), input))
  })

  router.post('/:number/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playFinishInputSchema)
    return c.json(await deps.finishQuiz(await shareTokenOf(c), input))
  })

  router.post('/:number/matching/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playMatchingFinishInputSchema)
    return c.json(await deps.finishMatching(await shareTokenOf(c), input))
  })

  router.post('/:number/true-false/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playTrueFalseCheckInputSchema)
    return c.json(await deps.checkTrueFalse(await shareTokenOf(c), input))
  })

  router.post('/:number/true-false/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playTrueFalseFinishInputSchema)
    return c.json(await deps.finishTrueFalse(await shareTokenOf(c), input))
  })

  router.post('/:number/fill-blanks/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playFillBlanksFinishInputSchema)
    return c.json(await deps.finishFillBlanks(await shareTokenOf(c), input))
  })

  router.post('/:number/group-sort/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playGroupSortFinishInputSchema)
    return c.json(await deps.finishGroupSort(await shareTokenOf(c), input))
  })

  router.post('/:number/anagram/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playAnagramCheckInputSchema)
    return c.json(await deps.checkAnagram(await shareTokenOf(c), input))
  })

  router.post('/:number/anagram/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playAnagramFinishInputSchema)
    return c.json(await deps.finishAnagram(await shareTokenOf(c), input))
  })

  router.post('/:number/crossword/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playCrosswordCheckInputSchema)
    return c.json(await deps.checkCrossword(await shareTokenOf(c), input))
  })

  router.post('/:number/crossword/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playCrosswordFinishInputSchema)
    return c.json(await deps.finishCrossword(await shareTokenOf(c), input))
  })

  router.post('/:number/word-search/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playWordSearchCheckInputSchema)
    return c.json(await deps.checkWordSearch(await shareTokenOf(c), input))
  })

  router.post('/:number/word-search/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playWordSearchFinishInputSchema)
    return c.json(await deps.finishWordSearch(await shareTokenOf(c), input))
  })

  router.post('/:number/rank-order/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playRankOrderCheckInputSchema)
    return c.json(await deps.checkRankOrder(await shareTokenOf(c), input))
  })

  router.post('/:number/short-answer/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playShortAnswerCheckInputSchema)
    return c.json(await deps.checkShortAnswer(await shareTokenOf(c), input))
  })

  router.post('/:number/short-answer/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playShortAnswerFinishInputSchema)
    return c.json(await deps.finishShortAnswer(await shareTokenOf(c), input))
  })

  router.post('/:number/missing-letters/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playMissingLettersCheckInputSchema)
    return c.json(await deps.checkMissingLetters(await shareTokenOf(c), input))
  })

  router.post('/:number/missing-letters/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playMissingLettersFinishInputSchema)
    return c.json(await deps.finishMissingLetters(await shareTokenOf(c), input))
  })

  router.post('/:number/combo/check', deps.limiters.check.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playComboCheckInputSchema)
    return c.json(await deps.checkCombo(await shareTokenOf(c), input))
  })

  router.post('/:number/combo/finish', deps.limiters.finish.middleware(byIp), async (c) => {
    const input = await readJsonBody(c, playComboFinishInputSchema)
    return c.json(await deps.finishCombo(await shareTokenOf(c), input))
  })

  return router
}
