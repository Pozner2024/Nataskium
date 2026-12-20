<template>
  <div class="default-layout">
    <AppHeader />
    <div class="default-layout__content">
      <slot />
    </div>
    <PreFooter v-if="withPreFooter && route.meta.preFooter !== false" />
    <AppFooter />
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted } from 'vue'
import { useRoute } from '#imports'
import { restoreSession } from '@/features/auth'
import { initPcbGlow } from '@/shared'
import { AppFooter } from '@/widgets/app-footer'
import { AppHeader } from '@/widgets/app-header'

const PreFooter = defineAsyncComponent(async () => (await import('@/widgets/pre-footer')).PreFooter)

let stopPcbGlow: (() => void) | null = null
onMounted(() => {
  stopPcbGlow = initPcbGlow()
  void restoreSession()
})
onBeforeUnmount(() => {
  stopPcbGlow?.()
})

// Призыв «Начните прямо сейчас» не нужен на страницах без учебного контента, например на ошибке.
// Страница отключает его через definePageMeta({ preFooter: false }), ошибка — через проп
const route = useRoute()
withDefaults(defineProps<{ withPreFooter?: boolean }>(), { withPreFooter: true })
</script>

<style scoped lang="scss">
.default-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.default-layout__content {
  display: flex;
  flex: 1;
  flex-direction: column;
}
</style>
