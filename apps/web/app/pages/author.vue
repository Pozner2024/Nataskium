<template>
  <SiteInfoPage kind="author" />
</template>

<script setup lang="ts">
import SiteInfoPage from '@/pages/SiteInfoPage.vue'

definePageMeta({ name: 'author', preFooter: false })
</script>
