<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <NatAssistant />
</template>

<script setup lang="ts">
import { useHtmlLang, useSiteTitle } from '@/shared'
import { NatAssistant } from '@/widgets/nat-assistant'

useHtmlLang()
useSiteTitle()
</script>
