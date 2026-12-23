<template>
  <main class="error-page" data-pcb>
    <PcbGlow />
    <NatGear compact />
    <p v-if="status" class="error-page__code">{{ status }}</p>
    <h1 class="error-page__title">{{ text.title }}</h1>
    <p v-if="text.description" class="error-page__description">{{ text.description }}</p>
    <AppButton color="blue" :to="localePath('/')">{{ t('errorPage.home') }}</AppButton>
  </main>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useI18n, useLocalePath, useSeoMeta } from '#imports'
import { AppButton, PcbGlow } from '@/shared'
import { NAT_SCENE_LOADERS } from '@/shared/nat'

const NatGear = defineAsyncComponent(NAT_SCENE_LOADERS.gear)

const props = defineProps<{
  status?: number
}>()

const NOT_FOUND_CODE = 404

const { t } = useI18n()
const localePath = useLocalePath()

// Текст ошибки с сервера не показываем: в нём могут быть внутренние детали
const text = computed(() => {
  if (props.status === NOT_FOUND_CODE) {
    return { title: t('errorPage.notFound.title'), description: '' }
  }
  return { title: t('errorPage.serverError.title'), description: t('errorPage.serverError.description') }
})

useSeoMeta({ title: () => text.value.title, robots: 'noindex, nofollow' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.error-page {
  --nat-unit: 0.34px;

  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  padding: 32px var(--gutter) 48px;
  text-align: center;
  @include board-zones(radial-gradient(ellipse 75% 50% at 100% 0%, #000 0%, transparent 100%));

  background: var(--color-white);
}

.error-page__code {
  margin: 16px 0 0;
  color: var(--color-blue-dark);
  font-family: var(--font-display);
  font-size: var(--text-l);
  font-weight: 700;
}

.error-page__title {
  @include section-title;

  margin: 12px 0 32px;

  &:has(+ .error-page__description) {
    margin-bottom: 12px;
  }
}

.error-page__description {
  @include body-text;

  margin-bottom: 32px;
  color: var(--color-text-muted);
}
</style>
