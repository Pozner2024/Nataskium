import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@nataskium/shared/locales'
import { defineNitroPlugin } from '#imports'

const LANG_ATTRIBUTE = /(^|\s)lang=/

// На страницах с ssr: false useHtmlLang срабатывает только в браузере: до запуска скриптов язык берётся из адреса
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:html', (html, { event }) => {
    if (html.htmlAttrs.some((attribute) => LANG_ATTRIBUTE.test(attribute))) return
    const prefix = event.path.split(/[/?]/)[1]
    const locale = SUPPORTED_LOCALES.find((code) => code === prefix) ?? DEFAULT_LOCALE
    html.htmlAttrs.push(`lang="${locale}"`)
  })
})
