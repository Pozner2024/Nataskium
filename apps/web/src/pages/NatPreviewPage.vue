<template>
  <main class="nat-preview-page">
    <h1 class="nat-preview-page__title">Нат</h1>
    <p class="nat-preview-page__hint">Нажмите на Ната</p>
    <div class="nat-preview-page__grid">
      <section
        v-for="scene in SCENES"
        :key="scene.name"
        class="nat-preview-page__card"
      >
        <component :is="scene.component" v-bind="scene.props" />
        <h2 class="nat-preview-page__name">{{ scene.name }}</h2>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { defineAsyncComponent, type Component } from 'vue'
import { useSeoMeta } from '#imports'
import { NAT_SCENE_LOADERS } from '@/shared/nat'

useSeoMeta({ robots: 'noindex, nofollow' })

function asyncNat(loader: () => Promise<Component>): Component {
  return defineAsyncComponent({ loader, suspensible: false })
}

interface PreviewScene {
  name: string
  component: Component
  props?: Record<string, unknown>
}

const SCENES: PreviewScene[] = [
  { name: 'Собирает задание', component: asyncNat(NAT_SCENE_LOADERS.cards) },
  { name: 'Атом', component: asyncNat(NAT_SCENE_LOADERS.atom) },
  { name: 'Сатурн', component: asyncNat(NAT_SCENE_LOADERS.saturn) },
  { name: 'Галактика', component: asyncNat(NAT_SCENE_LOADERS.galaxy) },
  { name: 'Шестерёнки', component: asyncNat(NAT_SCENE_LOADERS.gear) },
  { name: 'Геометрия', component: asyncNat(NAT_SCENE_LOADERS.geometry) },
  { name: 'Лампочка', component: asyncNat(NAT_SCENE_LOADERS.bulb) },
  { name: 'Буквы', component: asyncNat(NAT_SCENE_LOADERS.letters) },
  { name: 'Музыка', component: asyncNat(NAT_SCENE_LOADERS.music) },
  { name: 'Нат-художник', component: asyncNat(NAT_SCENE_LOADERS.painter) },
  { name: 'Нат-информатик', component: asyncNat(NAT_SCENE_LOADERS.code) },
  { name: 'Нат-мастер', component: asyncNat(NAT_SCENE_LOADERS.master) },
  { name: 'Нат-исследователь', component: asyncNat(NAT_SCENE_LOADERS.explorer) },
  { name: 'Нат с пазлом', component: asyncNat(NAT_SCENE_LOADERS.puzzle) },
  { name: 'Нат-калейдоскоп', component: asyncNat(NAT_SCENE_LOADERS.kaleidoscope) },
  { name: 'Мозг', component: asyncNat(NAT_SCENE_LOADERS.brain) },
  { name: 'Учитель', component: asyncNat(NAT_SCENE_LOADERS.teacher) },
  { name: 'Студенты', component: asyncNat(NAT_SCENE_LOADERS.students) },
  { name: 'Обучение', component: asyncNat(NAT_SCENE_LOADERS.study) },
]
</script>

<style scoped lang="scss">
.nat-preview-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  min-height: 100vh;
  padding: 32px 16px;
  overflow-x: clip;

  &__title {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-xl);
    font-weight: 500;
  }

  &__hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-s);
  }

  &__grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-end;
    gap: 32px;
    width: min(1400px, 100%);
  }

  &__card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    max-width: 100%;
  }

  &__name {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-s);
    font-weight: 500;
  }
}
</style>
