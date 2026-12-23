<template>
  <main class="site-info">
    <h1 class="site-info__title">{{ title }}</h1>
    <HowToStart v-if="kind === 'help'" />
    <div v-else class="site-info__body">
      <template v-if="kind === 'faq'">
        <section v-for="topic in FAQ_TOPICS" :key="topic">
          <h2 class="site-info__heading">{{ t(`natAssistant.articles.${topic}.chip`) }}</h2>
          <p>{{ t(`natAssistant.articles.${topic}.answer`) }}</p>
        </section>
      </template>
      <template v-else-if="kind === 'pricing'">
        <h2 class="site-info__heading">{{ t('teacher.settings.subscription.plan') }}</h2>
        <p>{{ t('teacher.settings.subscription.soon') }}</p>
      </template>
      <template v-else>
        <p>{{ t('footer.author') }}</p>
        <p>{{ t('home.meta.description') }}</p>
      </template>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useSeoMeta } from '#imports'
import { HowToStart } from '@/widgets/how-to-start'

const FAQ_TOPICS = ['createActivity', 'libraryTake', 'gradingScale', 'shareLink', 'authStudentNoAccount']
const props = defineProps<{ kind: 'faq' | 'help' | 'pricing' | 'author' }>()
const { t } = useI18n()
const title = computed(() => props.kind === 'author' ? t('footer.about') : t(`nav.${props.kind}`))
useSeoMeta({ title: () => title.value })
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.site-info {
  overflow-wrap: anywhere;
}

.site-info__title {
  @include section-title;

  padding: 24px var(--gutter);
}

.site-info__body {
  display: grid;
  gap: 16px;
  padding: 0 var(--gutter) 32px;
  line-height: 1.6;
}

.site-info__heading {
  margin-bottom: 8px;
  font-family: var(--font-display);
  font-size: var(--text-l);
}
</style>
