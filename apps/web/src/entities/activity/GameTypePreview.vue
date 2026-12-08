<template>
  <span class="game-type-preview" aria-hidden="true">
    <svg v-if="type === 'quiz'" viewBox="0 0 160 120">
      <rect class="game-type-preview__box" x="12" y="12" width="136" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="22" y="21" width="84" height="8" rx="4" />
      <rect class="game-type-preview__box" x="12" y="46" width="64" height="28" rx="6" />
      <rect class="game-type-preview__bar" x="22" y="57" width="36" height="6" rx="3" />
      <rect class="game-type-preview__box" x="84" y="46" width="64" height="28" rx="6" />
      <rect class="game-type-preview__bar" x="94" y="57" width="28" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="12" y="80" width="64" height="28" rx="6" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="22" y="91" width="24" height="6" rx="3" />
      <path class="game-type-preview__glyph" d="M54 94l4 4 8-8" />
      <rect class="game-type-preview__box" x="84" y="80" width="64" height="28" rx="6" />
      <rect class="game-type-preview__bar" x="94" y="91" width="40" height="6" rx="3" />
    </svg>

    <svg v-else-if="type === 'matching'" viewBox="0 0 160 120">
      <path class="game-type-preview__link" d="M52 24C72 24 72 60 92 60M52 60C72 60 72 96 92 96M52 96C72 96 72 24 92 24" />
      <rect class="game-type-preview__box" x="12" y="12" width="40" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="20" y="21" width="24" height="6" rx="3" />
      <rect class="game-type-preview__box" x="12" y="48" width="40" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="20" y="57" width="18" height="6" rx="3" />
      <rect class="game-type-preview__box" x="12" y="84" width="40" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="20" y="93" width="22" height="6" rx="3" />
      <rect class="game-type-preview__box" x="92" y="12" width="56" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="100" y="18" width="40" height="5" rx="2.5" />
      <rect class="game-type-preview__bar" x="100" y="26" width="26" height="5" rx="2.5" />
      <rect class="game-type-preview__box" x="92" y="48" width="56" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="100" y="54" width="36" height="5" rx="2.5" />
      <rect class="game-type-preview__bar" x="100" y="62" width="30" height="5" rx="2.5" />
      <rect class="game-type-preview__box" x="92" y="84" width="56" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="100" y="90" width="40" height="5" rx="2.5" />
      <rect class="game-type-preview__bar" x="100" y="98" width="20" height="5" rx="2.5" />
      <circle class="game-type-preview__dot" cx="52" cy="24" r="3.5" />
      <circle class="game-type-preview__dot" cx="92" cy="60" r="3.5" />
      <circle class="game-type-preview__dot" cx="52" cy="60" r="3.5" />
      <circle class="game-type-preview__dot" cx="92" cy="96" r="3.5" />
      <circle class="game-type-preview__dot" cx="52" cy="96" r="3.5" />
      <circle class="game-type-preview__dot" cx="92" cy="24" r="3.5" />
    </svg>

    <svg v-else-if="kind === 'truefalse'" viewBox="0 0 160 120">
      <rect class="game-type-preview__box" x="12" y="12" width="136" height="54" rx="6" />
      <rect class="game-type-preview__bar" x="24" y="26" width="112" height="8" rx="4" />
      <rect class="game-type-preview__bar" x="24" y="42" width="76" height="8" rx="4" />
      <rect class="game-type-preview__yes" x="12" y="74" width="64" height="34" rx="6" />
      <path class="game-type-preview__glyph" d="M36 91l6 6 11-12" />
      <rect class="game-type-preview__no" x="84" y="74" width="64" height="34" rx="6" />
      <path class="game-type-preview__glyph" d="M110 85l12 12M122 85l-12 12" />
    </svg>

    <svg v-else-if="kind === 'fillblanks'" viewBox="0 0 160 120">
      <rect class="game-type-preview__box" x="12" y="12" width="136" height="62" rx="6" />
      <rect class="game-type-preview__bar" x="22" y="27" width="38" height="8" rx="4" />
      <rect class="game-type-preview__accent" x="66" y="25" width="32" height="12" rx="4" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="72" y="29" width="20" height="4" rx="2" />
      <rect class="game-type-preview__bar" x="104" y="27" width="34" height="8" rx="4" />
      <rect class="game-type-preview__bar" x="22" y="49" width="26" height="8" rx="4" />
      <rect class="game-type-preview__accent" x="54" y="47" width="36" height="12" rx="4" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="60" y="51" width="24" height="4" rx="2" />
      <rect class="game-type-preview__bar" x="96" y="49" width="36" height="8" rx="4" />
      <rect class="game-type-preview__box" x="12" y="82" width="40" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="20" y="92" width="24" height="6" rx="3" />
      <rect class="game-type-preview__box" x="60" y="82" width="40" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="68" y="92" width="24" height="6" rx="3" />
      <rect class="game-type-preview__box" x="108" y="82" width="40" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="116" y="92" width="24" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'groupsort'" viewBox="0 0 160 120">
      <rect class="game-type-preview__box" x="34" y="12" width="92" height="28" rx="6" />
      <rect class="game-type-preview__bar" x="48" y="22" width="64" height="8" rx="4" />
      <rect class="game-type-preview__accent" x="12" y="48" width="64" height="26" rx="6" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="22" y="58" width="40" height="6" rx="3" />
      <rect class="game-type-preview__box" x="84" y="48" width="64" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="94" y="58" width="38" height="6" rx="3" />
      <rect class="game-type-preview__box" x="12" y="82" width="64" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="22" y="92" width="36" height="6" rx="3" />
      <rect class="game-type-preview__box" x="84" y="82" width="64" height="26" rx="6" />
      <rect class="game-type-preview__bar" x="94" y="92" width="44" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'anagram'" viewBox="0 0 160 120">
      <rect class="game-type-preview__box" x="20" y="14" width="120" height="18" rx="6" />
      <rect class="game-type-preview__bar" x="34" y="20" width="92" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="14" y="46" width="28" height="28" rx="6" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="23" y="57" width="10" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="48" y="46" width="28" height="28" rx="6" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="57" y="57" width="10" height="6" rx="3" />
      <rect class="game-type-preview__box" x="82" y="46" width="28" height="28" rx="6" />
      <rect class="game-type-preview__box" x="116" y="46" width="28" height="28" rx="6" />
      <rect class="game-type-preview__box" x="32" y="84" width="28" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="41" y="93" width="10" height="6" rx="3" />
      <rect class="game-type-preview__box" x="66" y="84" width="28" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="75" y="93" width="10" height="6" rx="3" />
      <rect class="game-type-preview__box" x="100" y="84" width="28" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="109" y="93" width="10" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'flippairs'" viewBox="0 0 160 120">
      <rect class="game-type-preview__accent" x="16" y="14" width="38" height="42" rx="6" />
      <circle class="game-type-preview__bar game-type-preview__bar--on" cx="35" cy="35" r="8" />
      <rect class="game-type-preview__box" x="61" y="14" width="38" height="42" rx="6" />
      <rect class="game-type-preview__bar" x="72" y="32" width="16" height="6" rx="3" />
      <rect class="game-type-preview__box" x="106" y="14" width="38" height="42" rx="6" />
      <rect class="game-type-preview__bar" x="117" y="32" width="16" height="6" rx="3" />
      <rect class="game-type-preview__box" x="16" y="64" width="38" height="42" rx="6" />
      <rect class="game-type-preview__bar" x="27" y="82" width="16" height="6" rx="3" />
      <rect class="game-type-preview__box" x="61" y="64" width="38" height="42" rx="6" />
      <rect class="game-type-preview__bar" x="72" y="82" width="16" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="106" y="64" width="38" height="42" rx="6" />
      <circle class="game-type-preview__bar game-type-preview__bar--on" cx="125" cy="85" r="8" />
    </svg>

    <svg v-else-if="kind === 'crossword'" viewBox="0 0 160 120">
      <rect class="game-type-preview__box" x="14" y="14" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="37" y="14" width="20" height="20" rx="5" />
      <rect class="game-type-preview__accent" x="60" y="14" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="83" y="14" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="60" y="37" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="106" y="37" width="20" height="20" rx="5" />
      <rect class="game-type-preview__accent" x="60" y="60" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="83" y="60" width="20" height="20" rx="5" />
      <rect class="game-type-preview__accent" x="106" y="60" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="129" y="60" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="60" y="83" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="106" y="83" width="20" height="20" rx="5" />
    </svg>

    <svg v-else-if="kind === 'wordsearch'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="36" y="16" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="60" y="16" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="84" y="16" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="108" y="16" width="20" height="20" rx="5" />

      <rect class="game-type-preview__accent" x="36" y="40" width="68" height="20" rx="6" />
      <rect class="game-type-preview__box" x="108" y="40" width="20" height="20" rx="5" />

      <rect class="game-type-preview__box" x="36" y="64" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="60" y="64" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="84" y="64" width="20" height="20" rx="5" />
      <rect class="game-type-preview__yes" x="108" y="64" width="20" height="44" rx="6" />

      <rect class="game-type-preview__box" x="36" y="88" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="60" y="88" width="20" height="20" rx="5" />
      <rect class="game-type-preview__box" x="84" y="88" width="20" height="20" rx="5" />
    </svg>

    <svg v-else-if="kind === 'rankorder'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="18" y="14" width="102" height="24" rx="6" />
      <circle class="game-type-preview__dot" cx="32" cy="26" r="5" />
      <rect class="game-type-preview__bar" x="44" y="23" width="60" height="6" rx="3" />

      <rect class="game-type-preview__accent" x="18" y="48" width="102" height="24" rx="6" />
      <circle class="game-type-preview__bar game-type-preview__bar--on" cx="32" cy="60" r="5" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="44" y="57" width="64" height="6" rx="3" />

      <rect class="game-type-preview__box" x="18" y="82" width="102" height="24" rx="6" />
      <circle class="game-type-preview__dot" cx="32" cy="94" r="5" />
      <rect class="game-type-preview__bar" x="44" y="91" width="52" height="6" rx="3" />

      <path class="game-type-preview__link" d="M138 30v60M131 37l7-7 7 7M131 83l7 7 7-7" />
    </svg>

    <svg v-else-if="kind === 'shortanswer'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="16" y="16" width="128" height="44" rx="8" />
      <rect class="game-type-preview__bar" x="28" y="28" width="104" height="7" rx="3.5" />
      <rect class="game-type-preview__bar" x="28" y="42" width="70" height="7" rx="3.5" />

      <rect class="game-type-preview__box" x="16" y="72" width="88" height="30" rx="8" />
      <rect class="game-type-preview__bar" x="28" y="84" width="42" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="74" y="79" width="3" height="16" rx="1.5" />

      <rect class="game-type-preview__accent" x="112" y="72" width="32" height="30" rx="8" />
      <path class="game-type-preview__glyph" d="M122 87l4 4 8-9" />
    </svg>

    <svg v-else-if="kind === 'combo'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="16" y="16" width="60" height="40" rx="8" />
      <rect class="game-type-preview__bar" x="24" y="26" width="36" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="24" y="38" width="44" height="10" rx="4" />

      <rect class="game-type-preview__yes" x="84" y="16" width="28" height="40" rx="8" />
      <rect class="game-type-preview__no" x="116" y="16" width="28" height="40" rx="8" />

      <rect class="game-type-preview__box" x="16" y="64" width="60" height="40" rx="8" />
      <rect class="game-type-preview__bar" x="24" y="78" width="26" height="6" rx="3" />
      <rect class="game-type-preview__accent" x="54" y="74" width="3" height="14" rx="1.5" />

      <rect class="game-type-preview__accent" x="84" y="64" width="18" height="40" rx="6" />
      <rect class="game-type-preview__box" x="106" y="64" width="18" height="40" rx="6" />
      <rect class="game-type-preview__accent" x="128" y="64" width="16" height="40" rx="6" />
    </svg>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { assertNever } from '@/shared'
import type { ActivityType } from './types'

// Схема игры без визуального стиля и без текста: плашки-заглушки из общего набора фигур. Рядом всегда стоит название типа
const props = defineProps<{
  type: ActivityType
}>()

const kind = computed<ActivityType>(() => {
  switch (props.type) {
    case 'quiz':
    case 'matching':
    case 'truefalse':
    case 'fillblanks':
    case 'groupsort':
    case 'anagram':
    case 'flippairs':
    case 'crossword':
    case 'wordsearch':
    case 'rankorder':
    case 'shortanswer':
    case 'combo':
      return props.type
    default:
      return assertNever(props.type)
  }
})
</script>

<style scoped lang="scss">
// Холст 160×120 (4:3): поля 12, шаг 8, скругление фигур 6. Новый тип рисуется из тех же фигур
.game-type-preview {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 14px;
  background: linear-gradient(160deg, #e9effd 0%, #dfe8fc 100%);

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.game-type-preview__box,
.game-type-preview__accent,
.game-type-preview__yes,
.game-type-preview__no {
  filter: drop-shadow(0 1.5px 1.5px rgb(37 73 197 / 0.18));
}

.game-type-preview__box {
  fill: var(--color-white);
}

.game-type-preview__accent {
  fill: var(--color-blue);
}

.game-type-preview__bar {
  fill: rgb(var(--rgb-night) / 0.2);
}

.game-type-preview__bar--on {
  fill: rgb(var(--rgb-white) / 0.75);
}

.game-type-preview__link {
  fill: none;
  stroke: var(--color-blue);
  stroke-width: 3;
  stroke-linecap: round;
}

.game-type-preview__dot {
  fill: var(--color-blue);
}

.game-type-preview__glyph {
  fill: none;
  stroke: var(--color-white);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.game-type-preview__yes {
  fill: var(--color-green-dark);
}

.game-type-preview__no {
  fill: var(--color-orange-dark);
}
</style>
