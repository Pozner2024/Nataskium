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

// suspensible: false — страница не ждёт кнопку помощника, если её файл задержался
const NatAssistant = defineAsyncComponent({
  loader: async () => (await import('@/widgets/nat-assistant')).NatAssistant,
  suspensible: false,
})

const route = useRoute()
const isAssistantHidden = computed(() => isHiddenAssistantRoute(route.path))

useHtmlLang()
useSiteTitle()
</script>
