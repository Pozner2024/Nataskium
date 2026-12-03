import { QUIZ_ACTIVITY, aiQuizResponseSchema, type AiQuizResponse } from '@nataskium/shared/schemas'

const THINK_BLOCK_PATTERN = /<think>[\s\S]*?<\/think>/gi
const CODE_FENCE_PATTERN = /^```(?:json)?\s*([\s\S]*?)\s*```$/i

export type QuizParseResult = { ok: true; data: AiQuizResponse } | { ok: false }

function extractJsonText(raw: string): string | null {
  const withoutThink = raw.replace(THINK_BLOCK_PATTERN, '').trim()
  const fenceMatch = CODE_FENCE_PATTERN.exec(withoutThink)
  const unwrapped = (fenceMatch?.[1] ?? withoutThink).trim()

  const start = unwrapped.indexOf('{')
  const end = unwrapped.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return null
  return unwrapped.slice(start, end + 1)
}

export function parseQuizOutput(raw: string, requestedCount: number): QuizParseResult {
  const jsonText = extractJsonText(raw)
  if (jsonText === null) return { ok: false }

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(jsonText)
  } catch {
    return { ok: false }
  }

  if (typeof parsedJson !== 'object' || parsedJson === null || Array.isArray(parsedJson)) {
    return { ok: false }
  }

  const record = parsedJson as Record<string, unknown>
  const rawQuestions = Array.isArray(record.questions) ? record.questions.slice(0, requestedCount) : record.questions

  const validated = aiQuizResponseSchema.safeParse({
    kind: QUIZ_ACTIVITY,
    title: record.title,
    questions: rawQuestions,
  })
  if (!validated.success) return { ok: false }

  return { ok: true, data: validated.data }
}
