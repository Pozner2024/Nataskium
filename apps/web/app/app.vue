<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <NatAssistant v-if="!isAssistantHidden" />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from '#imports'
import { isHiddenAssistantRoute, useHtmlLang, useSiteTitle } from '@/shared'

const NatAssistant = defineAsyncComponent(async () => (await import('@/widgets/nat-assistant')).NatAssistant)

const route = useRoute()
const isAssistantHidden = computed(() => isHiddenAssistantRoute(route.path))

useHtmlLang()
useSiteTitle()
</script>
