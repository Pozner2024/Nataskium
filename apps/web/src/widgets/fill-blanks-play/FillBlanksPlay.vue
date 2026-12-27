<template>
  <section class="fill-blanks-play">
    <p class="fill-blanks-play__sr-only" role="status">{{ timer.announcement.value }}</p>

    <p v-if="store.status === 'loading'" class="fill-blanks-play__loading" role="status">{{ t('play.loading') }}</p>

    <div v-else-if="store.status === 'notFound'" class="fill-blanks-play__status">
      <p class="fill-blanks-play__message" role="alert">{{ t('play.notFound') }}</p>
    </div>

    <div v-else-if="store.status === 'changed'" class="fill-blanks-play__status">
      <p class="fill-blanks-play__message" role="alert">{{ t('play.changed') }}</p>
      <button class="fill-blanks-play__button" type="button" @click="store.load()">{{ t('play.restart') }}</button>
    </div>

    <div v-else-if="store.status === 'failed'" class="fill-blanks-play__status">
      <p class="fill-blanks-play__message" role="alert">{{ t('play.failed') }}</p>
      <button class="fill-blanks-play__button" type="button" @click="store.retry()">{{ t('play.retry') }}</button>
    </div>

    <FillBlanksResult v-else-if="store.phase === 'result'" />
    <FillBlanksBoard v-else />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import type { PlayFillBlanksResponse } from '@/entities/fill-blanks'
import { PLAY_TIMER_KEY, usePlayerPause, usePlayerScrollRelease } from '@/features/play-session'
import type { PlaySource } from '@/shared'
import FillBlanksBoard from './components/FillBlanksBoard.vue'
import FillBlanksResult from './components/FillBlanksResult.vue'
import { useFillBlanksPlayStore } from './store'
import { useFillBlanksPlayTimer } from './useFillBlanksPlayTimer'

// initial — ответ GET, уже полученный PlayPage; без него виджет загружает задание сам
const props = defineProps<{ source: PlaySource; initial?: PlayFillBlanksResponse }>()

const { t } = useI18n()
const store = useFillBlanksPlayStore()
usePlayerPause(store.pauseClock, store.resumeClock)

const timer = useFillBlanksPlayTimer()
provide(PLAY_TIMER_KEY, timer)
usePlayerScrollRelease(() => store.status !== 'ready' || store.phase === 'result')

useSeoMeta({ title: () => store.title, robots: 'noindex, nofollow' })

onMounted(() => store.load(props.source, props.initial))
// Стор живёт между показами: без очистки следующий показ на миг рисует старое задание и теряет вылет
onBeforeUnmount(() => store.dispose())
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;
@use '@/assets/styles/breakpoints.module' as *;

// Колонка игры на фоне проигрывателя. На широком экране — во всю ширину слота: нижняя полоса «Проверить»
// липнет к его низу, поэтому снизу отступа нет
.fill-blanks-play {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  min-height: 100%;
  margin: 0 auto;
  padding: 8px var(--gutter) 24px;
  color: var(--g-text);

  @include tablet-or-phone-landscape {
    max-width: none;
    padding: 0;
  }
}

.fill-blanks-play__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.fill-blanks-play__loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 48px 0 0;
  color: var(--g-muted);
  font-weight: 500;

  &::before {
    content: '';
    width: 36px;
    height: 36px;
    border: 4px solid var(--g-surface);
    border-top-color: var(--g-accent);
    border-radius: 50%;
    animation: fill-blanks-play-spin 0.9s linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
}

@keyframes fill-blanks-play-spin {
  to {
    transform: rotate(1turn);
  }
}

.fill-blanks-play__status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  margin-top: 32px;
  padding: 28px 20px 24px;
  text-align: center;
}

.fill-blanks-play__message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 0;
  font-size: var(--text-l);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 700;
    line-height: 1;
  }
}

.fill-blanks-play__button {
  @include play-secondary;
}
</style>
