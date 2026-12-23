import './configureBrowserZod'

// Схемы берут z только отсюда: настройка для CSP применяется раньше любой схемы. Поэтому у index.ts нет побочных
// эффектов, и страница загружает схемы только своих типов заданий
export { z } from 'zod'
export type { ZodError, ZodType } from 'zod'
