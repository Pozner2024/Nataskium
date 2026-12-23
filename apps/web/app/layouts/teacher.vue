<template>
  <div v-if="auth.isAuthenticated && auth.loginVersion === loginVersion" class="teacher-layout">
    <!-- Шапка и вкладки прилипают вместе: вкладки всегда под шапкой, без расчёта её высоты -->
    <div class="teacher-layout__top">
      <AppHeader />
      <TeacherTabs :drawer-open="isDrawerOpen" @open-drawer="isDrawerOpen = true" />
    </div>

    <div v-if="isDrawerOpen" class="teacher-layout__drawer-backdrop" @click="isDrawerOpen = false">
      <div
        class="teacher-layout__drawer"
        role="dialog"
        aria-modal="true"
        :aria-label="t('teacher.sidebar.label')"
        @click.stop
      >
        <div class="teacher-layout__drawer-head">
          <span class="teacher-layout__drawer-title">{{ t('teacher.sidebar.drawerTitle') }}</span>
          <button
            class="teacher-layout__drawer-close"
            type="button"
            :aria-label="t('teacher.sidebar.closeDrawer')"
            @click="isDrawerOpen = false"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <TeacherSidebar drawer @navigate="isDrawerOpen = false" />
      </div>
    </div>

    <main class="teacher-layout__main" data-pcb>
      <PcbGlow />
      <div class="teacher-layout__body" :class="{ 'teacher-layout__body--editor': isEditor }">
        <TeacherSidebar v-if="!isEditor" class="teacher-layout__sidebar" />
        <div class="teacher-layout__content">
          <slot />
        </div>
      </div>
    </main>
    <AppFooter />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useHead, useI18n, useLocalePath, useRoute, useRouter } from '#imports'
import { useFoldersStore } from '@/entities/folder'
import { restoreSession, useAuthStore } from '@/features/auth'
import { initPcbGlow, PcbGlow } from '@/shared'
import { AppFooter } from '@/widgets/app-footer'
import { AppHeader } from '@/widgets/app-header'
import { TeacherSidebar } from '@/widgets/teacher-sidebar'
import { TeacherTabs } from '@/widgets/teacher-tabs'

// Класс на <html>: прокрутка к элементу в фокусе учитывает липкую шапку с вкладками (global.scss)
useHead({ htmlAttrs: { class: 'has-sticky-tabs' } })

const { t } = useI18n()
const auth = useAuthStore()
const loginVersion = auth.loginVersion
const folders = useFoldersStore()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()

const isDrawerOpen = ref(false)
const isEditor = computed(() => route.meta.editor === true)

// Сначала размонтируем редактор вместе с его защитой от случайного ухода.
watch(() => auth.loginVersion, () => {
  folders.clear()
  void router.replace(localePath('/'))
}, { flush: 'post' })

watch(() => route.fullPath, () => {
  isDrawerOpen.value = false
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isDrawerOpen.value) isDrawerOpen.value = false
}

let stopPcbGlow: (() => void) | null = null
onMounted(() => {
  stopPcbGlow = initPcbGlow()
  void restoreSession()
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  stopPcbGlow?.()
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.teacher-layout__top {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
}

.teacher-layout__drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-teacher-drawer);
  display: flex;
  background: rgb(var(--rgb-night) / 0.45);

  @include desktop {
    display: none;
  }
}

.teacher-layout__drawer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(304px, 85vw);
  height: 100%;
  padding: 16px;
  overflow-y: auto;
  border-radius: 0 var(--radius-l) var(--radius-l) 0;
  background: var(--color-white);
  box-shadow: 12px 0 32px rgb(var(--rgb-night) / 0.22);
}

.teacher-layout__drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-left: 8px;
}

.teacher-layout__drawer-title {
  font-family: var(--font-display);
  font-size: var(--text-m);
  font-weight: 700;
}

.teacher-layout__drawer-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
  }
}

// Узор платы изолирует слой main: без z-index выпадающие меню внутри уходят под футер
.teacher-layout__main {
  z-index: var(--z-teacher-main);
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  padding: 20px var(--gutter) 40px;
  @include board-zones(
    radial-gradient(ellipse 80% 40% at 100% 0%, #000 0%, transparent 100%),
    radial-gradient(ellipse 70% 40% at 0% 100%, #000 0%, transparent 100%)
  );

  background: var(--color-white);
}

.teacher-layout__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  width: 100%;
  max-width: 1280px;
  margin-inline: auto;

  // Ширина = панель + промежуток + контейнер страницы: блок целиком по центру, отступы слева и справа равны
  @include desktop {
    flex-direction: row;
    align-items: flex-start;
    gap: var(--teacher-sidebar-gap);
    max-width: calc(var(--teacher-sidebar-width) + var(--teacher-sidebar-gap) + var(--container-max));
  }
}

.teacher-layout__body--editor {
  @include desktop {
    max-width: 1440px;
  }
}

.teacher-layout__sidebar {
  display: none;

  @include desktop {
    position: sticky;
    top: calc(var(--header-bar-height) + 20px);
    display: flex;
    flex: none;
    max-height: calc(100vh - var(--header-bar-height) - 40px);
    overflow-y: auto;
  }
}

.teacher-layout__content {
  flex: 1;
  min-width: 0;
  width: 100%;
}
</style>
