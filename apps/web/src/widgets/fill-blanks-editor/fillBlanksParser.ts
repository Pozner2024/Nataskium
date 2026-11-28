import { MAX_FILL_BLANKS } from '@nataskium/shared/schemas'

export type FillBlanksSyntaxErrorCode = 'emptyBlank' | 'unclosedBracket' | 'strayBracket' | 'nestedBracket' | 'blankNewline'

export type FillBlanksSyntaxError = {
  code: FillBlanksSyntaxErrorCode
  index: number
}

export type BlankSpan = {
  index: number
  rawWord: string
  word: string
  start: number
  end: number
}

export type ParsedFillBlanks = {
  segments: string[]
  blanks: string[]
  spans: BlankSpan[]
  syntaxErrors: FillBlanksSyntaxError[]
}

export type SelectionWrapReason = 'empty' | 'multiline' | 'hasBrackets' | 'insideBlank' | 'limitReached'

export type SelectionWrapResult = {
  text: string
  selectionStart: number
  selectionEnd: number
  wrapped: boolean
  reason?: SelectionWrapReason
}

// Совпадает с normalizeSegmentWhitespace на сервере, чтобы счётчик длины 1-в-1 соответствовал схеме
export function normalizeSegmentText(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/[\t\r]/g, ' ')
}

// Разбор связного текста с пропусками [слово] за один проход.
// Инвариант segments.length === blanks.length + 1 сохраняется даже при синтаксических ошибках
export function parseFillBlanksText(text: string): ParsedFillBlanks {
  const segments: string[] = []
  const blanks: string[] = []
  const spans: BlankSpan[] = []
  const syntaxErrors: FillBlanksSyntaxError[] = []

  let segmentStart = 0
  let blankStart = -1

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (blankStart === -1) {
      if (ch === '[') blankStart = i
      else if (ch === ']') syntaxErrors.push({ code: 'strayBracket', index: i })
      continue
    }

    if (ch === '[') {
      syntaxErrors.push({ code: 'nestedBracket', index: i })
      continue
    }

    if (ch === ']') {
      const rawWord = text.slice(blankStart + 1, i)
      if (rawWord.includes('[')) {
        blankStart = -1
        continue
      }
      if (/[\r\n]/.test(rawWord)) {
        syntaxErrors.push({ code: 'blankNewline', index: blankStart })
        blankStart = -1
        continue
      }
      if (rawWord.trim() === '') {
        syntaxErrors.push({ code: 'emptyBlank', index: blankStart })
        blankStart = -1
        continue
      }
      segments.push(text.slice(segmentStart, blankStart))
      blanks.push(rawWord)
      spans.push({
        index: blanks.length - 1,
        rawWord,
        word: rawWord.trim().replace(/\t/g, ' '),
        start: blankStart,
        end: i + 1,
      })
      segmentStart = i + 1
      blankStart = -1
    }
  }

  if (blankStart !== -1) {
    syntaxErrors.push({ code: 'unclosedBracket', index: blankStart })
  }

  segments.push(text.slice(segmentStart))

  return { segments, blanks, spans, syntaxErrors }
}

export function serializeFillBlanksText(segments: readonly string[], blanks: readonly string[]): string {
  let out = segments[0] ?? ''
  for (let i = 0; i < blanks.length; i++) {
    out += `[${blanks[i]}]${segments[i + 1] ?? ''}`
  }
  return out
}

function isInsideOpenBracket(text: string, offset: number): boolean {
  let open = false
  for (let i = 0; i < offset; i++) {
    const ch = text[i]
    if (ch === '[' && !open) open = true
    else if (ch === ']' && open) open = false
  }
  return open
}

export function wrapSelectionAsBlank(
  text: string,
  start: number,
  end: number,
  currentBlankCount: number,
): SelectionWrapResult {
  const lo = Math.max(0, Math.min(start, end))
  const hi = Math.min(text.length, Math.max(start, end))
  const reject = (reason: SelectionWrapReason): SelectionWrapResult => ({
    text,
    selectionStart: lo,
    selectionEnd: hi,
    wrapped: false,
    reason,
  })

  if (currentBlankCount >= MAX_FILL_BLANKS) return reject('limitReached')

  let innerStart = lo
  while (innerStart < hi && /\s/.test(text[innerStart]!)) innerStart++
  let innerEnd = hi
  while (innerEnd > innerStart && /\s/.test(text[innerEnd - 1]!)) innerEnd--

  if (innerStart >= innerEnd) return reject('empty')

  const selected = text.slice(innerStart, innerEnd)
  if (/[\r\n]/.test(selected)) return reject('multiline')
  if (/[[\]]/.test(selected)) return reject('hasBrackets')

  const { spans } = parseFillBlanksText(text)
  const overlapsSpan = spans.some((span) => innerStart < span.end && innerEnd > span.start)
  if (overlapsSpan || isInsideOpenBracket(text, innerStart)) return reject('insideBlank')

  const nextText = `${text.slice(0, innerStart)}[${selected}]${text.slice(innerEnd)}`
  const caret = innerEnd + 2
  return {
    text: nextText,
    selectionStart: caret,
    selectionEnd: caret,
    wrapped: true,
  }
}

export function unmarkBlankInText(text: string, span: BlankSpan): string {
  if (text.slice(span.start, span.end) !== `[${span.rawWord}]`) return text
  return `${text.slice(0, span.start)}${span.rawWord}${text.slice(span.end)}`
}
