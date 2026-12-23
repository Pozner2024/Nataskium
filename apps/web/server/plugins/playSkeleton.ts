import { defineNitroPlugin } from '#imports'

// /play/<token> и /library/quiz/<номер>-<slug>, в том числе с префиксом языка
const PLAY_PATH_PATTERN = /^(?:\/[a-z]{2})?\/(?:play|library\/quiz)\/[^/]/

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
    if (PLAY_PATH_PATTERN.test(event.path)) html.body.push(PLAY_SKELETON)
  })
})
