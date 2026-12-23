<template>
  <main class="legal-document">
    <h1 class="legal-document__title">{{ title }}</h1>
    <p v-if="!content" class="legal-document__section">{{ t('footer.unpublished') }}</p>
    <section v-for="section in content?.sections" :key="section.heading" class="legal-document__section">
      <h2 class="legal-document__heading">{{ section.heading }}</h2>
      <p v-for="paragraph in section.paragraphs" :key="paragraph">{{ paragraph }}</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { createError, useI18n, useSeoMeta } from '#imports'
import { APPROVED_LEGAL_DOCUMENTS, useCurrentLocale } from '@/shared'

const NOT_FOUND_CODE = 404
const props = defineProps<{ kind: 'terms' | 'privacy' | 'refund' }>()
const { t } = useI18n()
const locale = useCurrentLocale()
const content = computed(() => APPROVED_LEGAL_DOCUMENTS?.[locale.value][props.kind])
if (!content.value && props.kind === 'terms') throw createError({ status: NOT_FOUND_CODE, fatal: true })
const title = computed(() => content.value?.title ?? t(`footer.${props.kind}`))
useSeoMeta({ title: () => title.value, robots: () => content.value ? undefined : 'noindex' })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.legal-document {
  padding: 24px var(--gutter);
  overflow-wrap: anywhere;
  line-height: 1.6;
}

.legal-document__title {
  @include section-title;
}

.legal-document__section {
  display: grid;
  gap: 12px;
  margin-top: 24px;
}

.legal-document__heading {
  font-family: var(--font-display);
  font-size: var(--text-l);
}
</style>
