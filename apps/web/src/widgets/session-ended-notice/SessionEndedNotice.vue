<template>
  <div ref="notice" class="session-ended-notice" role="alert">
    <div class="session-ended-notice__message">
      <p class="session-ended-notice__title">{{ t('teacher.sessionEnded.title') }}</p>
      <p class="session-ended-notice__text">{{ t('teacher.sessionEnded.text') }}</p>
    </div>
    <NuxtLink class="session-ended-notice__sign-in" :to="localePath(AUTH_PATHS.login)" target="_blank">
      {{ t('teacher.sessionEnded.signIn') }}
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { NuxtLink } from '#components'
import { useHead, useI18n, useLocalePath } from '#imports'
import { resumeEndedSession } from '@/features/auth'
import { AUTH_PATHS } from '@/shared'

const { t } = useI18n()
const localePath = useLocalePath()
const notice = useTemplateRef<HTMLElement>('notice')

// Класс на <html>: прокрутка к элементу в фокусе учитывает и сообщение (global.scss)
useHead({ htmlAttrs: { class: 'has-session-notice' } })

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') void resumeEndedSession()
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  // На низком экране шапка не закреплена, и сообщение появилось бы выше видимой части
  if (notice.value !== null && notice.value.getBoundingClientRect().bottom < 0) notice.value.scrollIntoView()
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibilityChange))
</script>

<style scoped lang="scss">
.session-ended-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 10px var(--gutter);
  border-top: 2px solid var(--color-orange);
  background: var(--color-white);
  box-shadow: 0 8px 20px rgb(var(--rgb-night) / 0.14);
}

.session-ended-notice__message {
  flex: 1 1 240px;
  min-width: 0;
}

.session-ended-notice__title,
.session-ended-notice__text {
  margin: 0;
  font-size: var(--text-s);
  line-height: 1.35;
}

.session-ended-notice__title {
  font-weight: 700;
}

.session-ended-notice__sign-in {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 20px;
  border-radius: var(--radius-pill);
  background: var(--color-blue-action);
  color: var(--color-white);
  font-size: var(--text-s);
  font-weight: 700;
  text-align: center;
  text-decoration: none;
}
</style>
