import type { Locale } from '@nataskium/shared/locales'

type LegalDocument = {
  title: string
  sections: { heading: string; paragraphs: string[] }[]
}

// Подключаем только согласованные редакции обоих документов на всех языках.
type LegalDocuments = { terms: LegalDocument; privacy: LegalDocument; refund?: LegalDocument }
export const APPROVED_LEGAL_DOCUMENTS: Record<Locale, LegalDocuments> | null = null
