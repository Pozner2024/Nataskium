import { readActivityRevision, setActivityRevision } from '../../../shared/utils/activityRevision'
import {
  type ComboInput,
  type ComboResponse,
  type ComboResponseBlock,
  comboWriteInputSchema,
  quizIdSchema,
} from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import type { RateLimiter } from '../../../shared/middleware'
import { assertNever, readJsonBody } from '../../../shared/utils'
import { comboNotFound } from '../application/comboErrors'
import type { StoredCombo } from '../types'

export const COMBO_ROUTES_BASE_PATH = '/api/combo'

const CREATED_STATUS = 201
const NO_CONTENT_STATUS = 204

export type ComboRouterDeps = {
  getCombo: (teacherId: string, id: string) => Promise<StoredCombo>
  createCombo: (teacherId: string, input: ComboInput) => Promise<StoredCombo>
  updateCombo: (teacherId: string, id: string, input: ComboInput, expectedRevision?: Date) => Promise<StoredCombo>
  deleteCombo: (teacherId: string, id: string) => Promise<void>
  imageUrl: (imageId: string) => string | null
  requireAuth: MiddlewareHandler
  limiters: { read: RateLimiter; write: RateLimiter; create: RateLimiter }
}

type ImageUrl = ComboRouterDeps['imageUrl']
const urlOf = (imageUrl: ImageUrl, imageId: string | null) => (imageId === null ? null : imageUrl(imageId))

function toResponseBlock(block: StoredCombo['blocks'][number], imageUrl: ImageUrl): ComboResponseBlock {
  switch (block.kind) {
    case 'quiz':
      return {
        kind: 'quiz',
        question: {
          text: block.question.text,
          imageId: block.question.imageId,
          imageUrl: urlOf(imageUrl, block.question.imageId),
          options: block.question.options.map((option) => ({
            text: option.text,
            isCorrect: option.isCorrect,
            imageId: option.imageId,
            imageUrl: urlOf(imageUrl, option.imageId),
          })),
        },
      }
    case 'truefalse':
      return { kind: 'truefalse', item: { statement: block.item.statement, answer: block.item.answer } }
    case 'shortanswer':
      return {
        kind: 'shortanswer',
        question: {
          text: block.question.text,
          imageId: block.question.imageId,
          imageUrl: urlOf(imageUrl, block.question.imageId),
          answers: block.question.answers,
        },
      }
    case 'anagram':
      return { kind: 'anagram', item: { word: block.item.word, hint: block.item.hint } }
    case 'missingletters':
      return {
        kind: 'missingletters',
        answerMode: block.answerMode,
        item: {
          word: block.item.word,
          hint: block.item.hint,
          imageId: block.item.imageId,
          imageUrl: urlOf(imageUrl, block.item.imageId),
          gaps: block.item.gaps,
        },
      }
    case 'rankorder':
      return {
        kind: 'rankorder',
        content: {
          prompt: block.content.prompt,
          startLabel: block.content.startLabel,
          endLabel: block.content.endLabel,
          items: block.content.items.map((item) => ({
            text: item.text,
            imageId: item.imageId,
            imageUrl: urlOf(imageUrl, item.imageId),
          })),
        },
      }
    default:
      return assertNever(block)
  }
}

function toComboResponse(activity: StoredCombo, imageUrl: ImageUrl): ComboResponse {
  return {
    id: activity.id,
    title: activity.title,
    shareToken: activity.shareToken,
    joinCode: activity.joinCode,
    ...(activity.hiddenFromLibrary ? { hiddenFromLibrary: true } : {}),
    showAnswers: activity.showAnswers,
    shuffleQuestions: activity.shuffleQuestions,
    gradingScale: activity.gradingScale,
    customGradingScale: activity.customGradingScale,
    group: activity.group,
    timer: activity.timer,
    introTheme: activity.introTheme,
    blocks: activity.blocks.map((block) => toResponseBlock(block, imageUrl)),
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }
}

function parseId(raw: string): string {
  const parsed = quizIdSchema.safeParse(raw)
  if (!parsed.success) throw comboNotFound()
  return parsed.data
}

export function makeComboRouter(deps: ComboRouterDeps) {
  const router = new Hono()
  const byTeacher = (c: Context) => c.get('teacherId')
  const readLimit = deps.limiters.read.middleware(byTeacher)
  const writeLimit = deps.limiters.write.middleware(byTeacher)
  const createLimit = deps.limiters.create.middleware(byTeacher)
  router.use(deps.requireAuth)

  router.post('/', writeLimit, createLimit, async (c) => {
    const input = await readJsonBody(c, comboWriteInputSchema)
    const activity = await deps.createCombo(c.get('teacherId'), input)
    setActivityRevision(c, activity)
    return c.json(toComboResponse(activity, deps.imageUrl), CREATED_STATUS)
  })

  router.get('/:id', readLimit, async (c) => {
    const activity = await deps.getCombo(c.get('teacherId'), parseId(c.req.param('id')))
    setActivityRevision(c, activity)
    return c.json(toComboResponse(activity, deps.imageUrl))
  })

  router.patch('/:id', writeLimit, async (c) => {
    const id = parseId(c.req.param('id'))
    const input = await readJsonBody(c, comboWriteInputSchema)
    const activity = await deps.updateCombo(c.get('teacherId'), id, input, readActivityRevision(c, id))
    setActivityRevision(c, activity)
    return c.json(toComboResponse(activity, deps.imageUrl))
  })

  router.delete('/:id', writeLimit, async (c) => {
    await deps.deleteCombo(c.get('teacherId'), parseId(c.req.param('id')))
    return c.body(null, NO_CONTENT_STATUS)
  })

  return router
}
