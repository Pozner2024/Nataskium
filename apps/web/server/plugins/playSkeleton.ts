import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@nataskium/shared/locales'
import { defineNitroPlugin } from '#imports'

// Только те префиксы, для которых в nuxt.config.ts включён ssr: false: на SSR-страницах 404 (/ru/play/..., /es/play/...)
// Nuxt не удаляет #__nuxt-loader, и скелетон навсегда перекрыл бы страницу ошибки
const HTTP_ERROR_STATUS = 400
const LOCALE_PREFIXES = SUPPORTED_LOCALES.filter((code) => code !== DEFAULT_LOCALE).join('|')
const PLAY_PATH_PATTERN = new RegExp(`^(?:\\/(?:${LOCALE_PREFIXES}))?\\/(?:play|library\\/quiz)\\/[^/]+\\/?$`)

// id — как у встроенного загрузчика Nuxt: он сам убирает этот блок, когда страница готова.
// Внутренняя разметка карточки повторяется в PlayPage.vue, стили общие — playSkeleton.scss
const PLAY_SKELETON = `<div id="__nuxt-loader"><div class="play-skeleton" aria-hidden="true">
<div class="play-skeleton__header"></div>
<div class="play-skeleton__player"><div class="play-skeleton__stage"><div class="play-skeleton__card">
<span class="play-skeleton__line play-skeleton__line--type"></span>
<span class="play-skeleton__line"></span>
<span class="play-skeleton__line play-skeleton__line--short"></span>
<span class="play-skeleton__line play-skeleton__line--button"></span>
</div></div></div>
</div></div>`

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:html', (html, { event }) => {
    const pathname = event.path.split('?')[0] ?? ''
    if (event.node.res.statusCode < HTTP_ERROR_STATUS && PLAY_PATH_PATTERN.test(pathname)) {
      html.body.push(PLAY_SKELETON)
    }
  })
})
