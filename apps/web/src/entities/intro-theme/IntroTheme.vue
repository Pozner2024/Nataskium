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
  <CrystallizationScene
    v-else-if="theme.key === 'crystallization'"
    ref="crystallization"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <GrainsScene
    v-else-if="theme.key === 'sands-of-time'"
    ref="sandsOfTime"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <BeyondThePageScene
    v-else-if="theme.key === 'beyond-the-page'"
    ref="book"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <ButterflyScene
    v-else-if="theme.key === 'butterfly'"
    ref="butterfly"
    :sound="sound"
    :active="active"
    :finished="finished"
    @clean="emit('clean')"
  />
  <KnowledgeEngineScene
    v-else-if="theme.key === 'knowledge-engine'"
    ref="knowledgeEngine"
    :sound="sound"
    :active="active"
    :finished="finished"
    @clean="emit('clean')"
  />
  <SunnyDeskScene
    v-else-if="theme.key === 'sunny-desk'"
    ref="sunnyDesk"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <BlossomScene
    v-else-if="theme.key === 'blossom'"
    ref="blossom"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <ChalkboardScene
    v-else-if="theme.key === 'chalkboard'"
    ref="chalkboard"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <CubeScene
    v-else-if="theme.key === 'cube'"
    ref="cube"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <MatrixScene
    v-else-if="theme.key === 'matrix'"
    ref="matrix"
    :sound="sound"
    :active="active"
    :finished="finished"
    @clean="emit('clean')"
  />
  <UniverseScene
    v-else-if="theme.key === 'universe'"
    ref="universe"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <StereometryScene
    v-else-if="theme.key === 'stereometry'"
    ref="stereometry"
    :state="state"
    :sound="sound"
    :active="active"
    :finished="finished"
    :total-stops="totalStops"
    @clean="emit('clean')"
  />
  <MechanicsScene v-else-if="theme.key === 'mechanics'" ref="mechanics" :state="state" :sound="sound" :active="active" @clean="emit('clean')" />
  <NatureOfLightScene
    v-else-if="theme.key === 'nature-of-light'"
    ref="natureOfLight"
    :state="state"
    :sound="sound"
    :active="active"
    @clean="emit('clean')"
  />
  <NataskiumScene v-else-if="isNataskiumTheme(theme.key)" ref="scene" :tone="theme.tone" :state="state" :sound="sound" @clean="emit('clean')" />
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { findTheme, isNataskiumTheme, isProbabilityTheme } from './catalog'
import type { IntroSound } from './types'
import MechanicsScene from './mechanics/MechanicsScene.vue'
import NataskiumScene from './nataskium/NataskiumScene.vue'
import NatureOfLightScene from './nature-of-light/NatureOfLightScene.vue'
import ProbabilityScene from './probability/ProbabilityScene.vue'
import StereometryScene from './stereometry/StereometryScene.vue'
import BeyondThePageScene from './beyond-the-page/BeyondThePageScene.vue'
import BlossomScene from './blossom/BlossomScene.vue'
import ButterflyScene from './butterfly/ButterflyScene.vue'
import ChalkboardScene from './chalkboard/ChalkboardScene.vue'
import CubeScene from './cube/CubeScene.vue'
import CrystallizationScene from './crystallization/CrystallizationScene.vue'
import GrainsScene from './sands-of-time/grains/GrainsScene.vue'
import KnowledgeEngineScene from './knowledge-engine/KnowledgeEngineScene.vue'
import SunnyDeskScene from './sunny-desk/SunnyDeskScene.vue'
import MatrixScene from './matrix/MatrixScene.vue'
import UniverseScene from './universe/UniverseScene.vue'

const { themeKey = null, state = 'clean', sound = null, active = false, finished = false, totalStops = 1 } = defineProps<{
  themeKey?: string | null
  state?: 'clean' | 'assembled'
  sound?: IntroSound | null
  active?: boolean
  finished?: boolean
  totalStops?: number
}>()

const emit = defineEmits<{ clean: [] }>()

const scene = useTemplateRef<InstanceType<typeof NataskiumScene>>('scene')
const probability = useTemplateRef<InstanceType<typeof ProbabilityScene>>('probability')
const stereometry = useTemplateRef<InstanceType<typeof StereometryScene>>('stereometry')
const mechanics = useTemplateRef<InstanceType<typeof MechanicsScene>>('mechanics')
const natureOfLight = useTemplateRef<InstanceType<typeof NatureOfLightScene>>('natureOfLight')
const theme = computed(() => findTheme(themeKey))
const universe = useTemplateRef<InstanceType<typeof UniverseScene>>('universe')
const matrix = useTemplateRef<InstanceType<typeof MatrixScene>>('matrix')
const cube = useTemplateRef<InstanceType<typeof CubeScene>>('cube')
const sandsOfTime = useTemplateRef<InstanceType<typeof GrainsScene>>('sandsOfTime')
const crystallization = useTemplateRef<InstanceType<typeof CrystallizationScene>>('crystallization')
const book = useTemplateRef<InstanceType<typeof BeyondThePageScene>>('book')
const butterfly = useTemplateRef<InstanceType<typeof ButterflyScene>>('butterfly')
const sunnyDesk = useTemplateRef<InstanceType<typeof SunnyDeskScene>>('sunnyDesk')
const blossom = useTemplateRef<InstanceType<typeof BlossomScene>>('blossom')
const knowledgeEngine = useTemplateRef<InstanceType<typeof KnowledgeEngineScene>>('knowledgeEngine')
const chalkboard = useTemplateRef<InstanceType<typeof ChalkboardScene>>('chalkboard')
const current = computed(() => chalkboard.value ?? knowledgeEngine.value ?? blossom.value ?? sunnyDesk.value ?? butterfly.value ?? book.value ?? crystallization.value ?? sandsOfTime.value ?? cube.value ?? matrix.value ?? universe.value ?? stereometry.value ?? mechanics.value ?? natureOfLight.value ?? probability.value ?? scene.value)

// Резолвится, когда интро дошло до чистой сцены (или пропущено)
async function play(): Promise<void> {
  await current.value?.play()
}

function skip() {
  current.value?.skip()
}

function advance(index?: number) {
  stereometry.value?.advance(index)
  mechanics.value?.advance()
  natureOfLight.value?.advance()
}

function interact() {
  stereometry.value?.interact()
}

function answer() {
  butterfly.value?.answer()
  knowledgeEngine.value?.answer()
  chalkboard.value?.answer()
  universe.value?.answer()
}

defineExpose({ play, skip, advance, interact, answer })
</script>
