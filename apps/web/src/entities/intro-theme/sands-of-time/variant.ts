import type { InjectionKey } from 'vue'

// Ролик или та же сцена кодом: на сайте идёт ролик, страница предпросмотра может включить код для сравнения
export type SandsVariant = 'film' | 'code'
export const SANDS_VARIANT: InjectionKey<SandsVariant> = Symbol('sands-variant')
