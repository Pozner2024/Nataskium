<template>
  <ProbabilityScene
    v-if="isProbabilityTheme(theme.key)"
    :key="theme.key"
    ref="probability"
    :tone="theme.tone"
    :state="state"
    :sound="sound"
    @clean="emit('clean')"
  />
  <NataskiumScene v-else-if="theme.kind === 'code'" ref="scene" :tone="theme.tone" :state="state" :sound="sound" @clean="emit('clean')" />
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { findTheme, isProbabilityTheme } from './catalog'
import type { IntroSound } from './types'
import NataskiumScene from './nataskium/NataskiumScene.vue'

import ProbabilityScene from './probability/ProbabilityScene.vue'
const { themeKey = null, state = 'clean', sound = null } = defineProps<{
  themeKey?: string | null
  state?: 'clean' | 'assembled'
  sound?: IntroSound | null
}>()

const emit = defineEmits<{ clean: [] }>()

const scene = useTemplateRef<InstanceType<typeof NataskiumScene>>('scene')
const probability = useTemplateRef<InstanceType<typeof ProbabilityScene>>('probability')
const theme = computed(() => findTheme(themeKey))

// Резолвится, когда интро дошло до чистой сцены (или пропущено)
async function play(): Promise<void> {
  await (probability.value ?? scene.value)?.play()
}

function skip() {
  const current = probability.value ?? scene.value
  current?.skip()
}

defineExpose({ play, skip })
</script>
