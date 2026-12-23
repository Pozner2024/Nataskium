<template>
  <aside v-if="showCheatSheets" class="editor-cheat-sheet" :aria-label="title ?? t('teacher.editorCheatSheet.label')" :data-kind="kind">
    <span class="editor-cheat-sheet__label">{{ t('teacher.editorCheatSheet.label') }}</span>
    <button
      class="editor-cheat-sheet__toggle"
      type="button"
      :aria-expanded="isExpanded"
      :aria-controls="copyId"
      @click="isExpanded = !isExpanded"
    >
      {{ title ?? t('teacher.editorCheatSheet.label') }}
    </button>
    <div :id="copyId" class="editor-cheat-sheet__copy" :class="{ 'editor-cheat-sheet__copy--expanded': isExpanded }">
      <h2 v-if="title" class="editor-cheat-sheet__title">{{ title }}</h2>
      <slot>
        <p>{{ t(`teacher.editorCheatSheet.tips.${kind}.play`) }}</p>
        <slot name="instructions">
          <p>{{ t(`teacher.editorCheatSheet.tips.${kind}.create`) }}</p>
          <p v-if="kind !== 'puzzle'">{{ t(`teacher.editorCheatSheet.tips.${kind}.settings`) }}</p>
        </slot>
      </slot>
    </div>
    <svg class="editor-cheat-sheet__drawing" viewBox="0 0 104 70" aria-hidden="true" focusable="false">
      <defs>
        <filter :id="`${inkId}-pencil`" x="-14%" y="-14%" width="128%" height="128%">
          <feTurbulence type="fractalNoise" baseFrequency=".17" numOctaves="2" seed="12" result="tooth" />
          <feDisplacementMap in="SourceGraphic" in2="tooth" scale="1.25" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <pattern
          v-for="tone in pencils"
          :id="`${inkId}-${tone.name}`"
          :key="tone.name"
          width="3.8"
          height="3.8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(39)"
        >
          <rect width="3.8" height="3.8" :fill="tone.paper" />
          <path d="M.8 -1v6m1.8-6v6" :stroke="tone.lead" stroke-width=".58" opacity=".43" />
        </pattern>
      </defs>
      <ellipse cx="53" cy="63" rx="38" ry="3" fill="#6479a8" opacity=".15" />
      <g :filter="`url(#${inkId}-pencil)`" :style="pencilFills">
        <path d="M14 13Q39 7 82 6q9 0 11 8l5 37q1 7-6 10l-70 3q-8 1-9-6L7 22q-1-7 7-9Z" class="blue-sheet" opacity=".75" />
        <path d="M13 10Q41 6 83 4q8 0 9 8l5 37q1 7-6 9l-71 4q-8 1-9-6L5 19q-1-7 8-9Z" fill="#fffdf8" stroke="#444d5e" />
        <path d="M10 19 15 56q1 4 5 4l46-3M20 10l47-3" stroke="#7b8390" stroke-width=".65" opacity=".65" />
        <g transform="translate(2 2) rotate(-4 48 32)">
          <g v-if="$slots.default">
            <rect x="22" y="9" width="53" height="46" rx="7" class="blue-sheet" />
            <path d="M43 20h20m-20 12h20m-20 12h20" class="grid-line" stroke-width="2.3" />
            <circle cx="33" cy="20" r="4.8" class="green-sheet" />
            <circle cx="33" cy="32" r="4.8" class="orange-sheet" />
            <circle cx="33" cy="44" r="4.8" class="green-sheet" />
            <path d="m31 20 1.5 1.5 2.5-3m-4 25.5 1.5 1.5 2.5-3" class="green-line" />
          </g>
          <g v-else-if="kind === 'puzzle'">
            <path d="M17 51V15h49v36Z" class="blue-sheet" />
            <path d="M18 45 32 30l10 11 8-7 15 13v3H18Z" class="green-sheet" />
            <circle cx="53" cy="24" r="4" class="orange-sheet" />
            <path d="M27 15v36m10-36v36m10-36v36m10-36v36M17 22h49m-49 7h49m-49 7h49m-49 7h49" class="grid-line" />
            <path d="M72 34h6v-2a3 3 0 0 1 6 0v2h5v15H72z" class="orange-sheet" transform="rotate(13 80 39)" />
          </g>
          <g v-else-if="kind === 'crossword' || kind === 'wordsearch'">
            <g v-if="kind === 'wordsearch'">
              <rect x="25" y="12" width="46" height="40" rx="4" class="blue-sheet" />
              <path d="M36.5 12v40M48 12v40m11.5-40v40M25 22h46m-46 10h46m-46 10h46" class="grid-line" />
              <path d="m31 17 34 30" class="green-line" stroke-width="7" opacity=".55" />
            </g>
            <g v-else>
              <path d="M41 10h12v17h24v12H53v15H41V39H18V27h23Z" class="blue-sheet" />
              <path d="M41 22h12M30 27v12m11-12v12m12-12v12m12-12v12M41 45h12" class="grid-line" />
              <rect x="41" y="27" width="12" height="12" class="orange-sheet" />
            </g>
          </g>
          <g v-else-if="kind === 'matching' || kind === 'groupsort'">
            <rect x="13" y="16" width="23" height="13" rx="4" class="blue-sheet" />
            <rect x="13" y="36" width="23" height="13" rx="4" class="green-sheet" />
            <rect x="61" y="16" width="23" height="13" rx="4" class="green-sheet" />
            <rect x="61" y="36" width="23" height="13" rx="4" class="blue-sheet" />
            <path v-if="kind === 'matching'" d="m37 22 22 21m-22 0 22-21" class="blue-line" stroke-dasharray="2 4" />
            <path v-else d="M39 32h17m-5-5 5 5-5 5M49 17v8m0 14v8" class="blue-line" />
          </g>
          <g v-else-if="kind === 'quiz' || kind === 'truefalse'">
            <rect x="21" y="9" width="54" height="46" rx="8" class="blue-sheet" />
            <path d="M31 19h27m-27 13h20m-20 12h20" class="grid-line" stroke-width="3" />
            <circle cx="62" cy="31" r="6" class="green-sheet" />
            <path d="m59 31 2 2 4-5" class="green-line" />
            <path v-if="kind === 'truefalse'" d="m59 41 6 6m0-6-6 6" class="orange-line" />
            <circle v-else cx="62" cy="44" r="4" class="blue-line" />
          </g>
          <g v-else-if="kind === 'fillblanks' || kind === 'shortanswer'">
            <path d="M14 23h21m27 0h19M14 43h38" class="blue-line" />
            <rect x="40" y="15" width="17" height="15" rx="3" class="green-sheet" />
            <path d="M62 43h18m-14-6 12-12 5 5-12 12-7 2Z" class="orange-sheet" />
          </g>
          <g v-else-if="kind === 'anagram' || kind === 'missingletters'">
            <rect x="14" y="23" width="20" height="21" rx="4" class="blue-sheet" />
            <rect x="38" y="23" width="20" height="21" rx="4" :class="kind === 'anagram' ? 'orange-sheet' : 'green-sheet'" />
            <rect x="62" y="23" width="20" height="21" rx="4" class="blue-sheet" />
            <path d="m20 37 4-8 4 8m-7-2h6m40-6v8h8" class="blue-line" />
            <path v-if="kind === 'anagram'" d="M37 15h22m-4-4 4 4-4 4m-10 11h7l-6 8h7" class="orange-line" />
            <path v-else d="M43 37h10" class="green-line" stroke-dasharray="2 3" />
          </g>
          <g v-else-if="kind === 'flippairs'">
            <rect x="20" y="15" width="26" height="35" rx="5" class="blue-sheet" transform="rotate(-10 33 32)" />
            <rect x="50" y="15" width="26" height="35" rx="5" class="green-sheet" transform="rotate(10 63 32)" />
            <path d="m29 34 5-8 6 8-6 4Zm28 0 5-8 6 8-6 4Z" class="blue-line" />
          </g>
          <g v-else>
            <rect x="18" y="13" width="37" height="10" rx="4" class="blue-sheet" />
            <rect x="18" y="27" width="37" height="10" rx="4" class="green-sheet" />
            <rect x="18" y="41" width="37" height="10" rx="4" class="orange-sheet" />
            <path v-if="kind === 'combo'" d="M63 32h17m-8.5-8.5v17" class="blue-line" />
            <path v-else d="M65 45V19m-5 5 5-5 5 5M76 19v26m-5-5 5 5 5-5" class="blue-line" />
          </g>
        </g>
      </g>
    </svg>
  </aside>
</template>

<script setup lang="ts">
import type { ActivityKind } from '@nataskium/shared/schemas'
import { ref, useId } from 'vue'
import { useI18n } from '#imports'
import { useEditorCheatSheets } from '../lib/useEditorCheatSheets'

defineProps<{ kind: ActivityKind; title?: string }>()
const { t } = useI18n()
const { visible: showCheatSheets } = useEditorCheatSheets()
const inkId = `editor-ink-${useId()}`
const copyId = useId()
// Только для телефона: на планшете и компьютере текст виден всегда
const isExpanded = ref(false)
const pencils = [
  { name: 'blue', paper: '#e7edff', lead: '#4573f4' },
  { name: 'green', paper: '#e9f2dc', lead: '#5ba339' },
  { name: 'orange', paper: '#fbe7d0', lead: '#e98d34' },
] as const
const pencilFills = Object.fromEntries(pencils.map(tone => [
  `--cheat-${tone.name}-fill`,
  `url(#${inkId}-${tone.name})`,
]))
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.editor-cheat-sheet {
  position: relative;
  display: grid;
  grid-template:
    "label drawing" auto
    "copy copy" auto
    / minmax(0, 1fr) clamp(57px, 16vw, 74px);
  align-items: center;
  gap: 3px 10px;
  min-width: 0;
  margin: 3px 4px 5px 0;
  padding: 6px 12px 6px 15px;
  border: 1px solid rgb(var(--rgb-blue) / 0.26);
  border-left: 2px solid rgb(var(--rgb-orange) / 0.7);
  border-radius: 4px 13px 15px 4px;
  background-color: var(--color-white);
  background-image:
    linear-gradient(to right, rgb(var(--rgb-blue) / 0.085) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(var(--rgb-blue) / 0.085) 1px, transparent 1px);
  background-size: 19px 19px;
  background-position: 7px 5px;
  box-shadow: 3px 4px 0 rgb(var(--rgb-blue) / 0.12), 0 6px 18px rgb(var(--rgb-blue) / 0.08);
  color: var(--color-text);

  @include tablet {
    grid-template:
      "label drawing" auto
      "copy drawing" 1fr
      / minmax(0, 1fr) clamp(96px, 12vw, 132px);
    align-items: start;
    gap: 5px 18px;
    padding: 13px 15px 14px 19px;
  }

  @include desktop {
    grid-template-columns: minmax(0, max-content) 118px;
    align-self: flex-start;
    justify-self: start;
    column-gap: 12px;
    width: fit-content;
    max-width: calc(100% - 4px);
  }

  &::before {
    content: '';
    position: absolute;
    top: -5px;
    right: 24px;
    width: 35px;
    height: 9px;
    transform: rotate(7deg);
    background: rgb(var(--rgb-orange) / 0.32);
    pointer-events: none;
  }
}

.editor-cheat-sheet__toggle {
  grid-area: label;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 700;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &::after {
    content: '';
    flex: none;
    width: 7px;
    height: 7px;
    margin-bottom: 4px;
    border-right: 2px solid currentcolor;
    border-bottom: 2px solid currentcolor;
    transform: rotate(45deg);
  }

  &[aria-expanded='true']::after {
    margin-bottom: -4px;
    transform: rotate(225deg);
  }

  @include tablet {
    display: none;
  }
}

.editor-cheat-sheet__label {
  grid-area: label;
  display: none;
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  overflow-wrap: anywhere;
  font-weight: 750;

  @include tablet {
    display: block;
  }
}

.editor-cheat-sheet__copy {
  grid-area: copy;
  display: none;
  gap: 7px;
  min-width: 0;
  max-width: 84ch;

  &--expanded {
    display: grid;
  }

  @include tablet {
    display: grid;
  }

  @include desktop {
    max-width: 72ch;
  }

  p,
  :slotted(p) {
    margin: 0;
    font-size: var(--text-s);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
}

.editor-cheat-sheet__title {
  display: none;
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 750;
  line-height: 1.35;
  overflow-wrap: anywhere;

  @include tablet {
    display: block;
  }
}

.editor-cheat-sheet__drawing {
  grid-area: drawing;
  align-self: center;
  display: block;
  width: 100%;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.65;
}

.blue-sheet { fill: var(--cheat-blue-fill); stroke: #455578; }
.green-sheet { fill: var(--cheat-green-fill); stroke: #4b6842; }
.orange-sheet { fill: var(--cheat-orange-fill); stroke: #865330; }
.blue-line { stroke: #4d628f; }
.green-line { stroke: #4f6e47; }
.orange-line { stroke: #a96631; }
.grid-line { stroke: #677387; stroke-width: 1; }
</style>
