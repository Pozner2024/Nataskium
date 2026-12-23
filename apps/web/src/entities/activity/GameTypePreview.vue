<template>
  <span class="game-type-preview" aria-hidden="true">
    <svg v-if="kind === 'quiz'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="12" y="12" width="136" height="28" rx="7" />
      <circle class="game-type-preview__orange" cx="25" cy="26" r="5" />
      <rect class="game-type-preview__bar" x="37" y="22.5" width="90" height="7" rx="3.5" />

      <rect class="game-type-preview__box" x="12" y="48" width="64" height="26" rx="7" />
      <rect class="game-type-preview__bar" x="22" y="58" width="38" height="6" rx="3" />

      <rect class="game-type-preview__blue" x="84" y="48" width="64" height="26" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="94" y="58" width="36" height="6" rx="3" />

      <rect class="game-type-preview__green" x="12" y="82" width="64" height="26" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="22" y="92" width="24" height="6" rx="3" />
      <path class="game-type-preview__glyph" d="M54 95l3.5 3.5 7.5-8" />

      <rect class="game-type-preview__box" x="84" y="82" width="64" height="26" rx="7" />
      <rect class="game-type-preview__bar" x="94" y="92" width="40" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'matching'" viewBox="0 0 160 120" fill="none">
      <path class="game-type-preview__link game-type-preview__link--blue" d="M54 26C76 26 78 60 100 60" />
      <path class="game-type-preview__link game-type-preview__link--green" d="M54 60C76 60 78 94 100 94" />
      <path class="game-type-preview__link game-type-preview__link--orange" d="M54 94C76 94 78 26 100 26" />

      <rect class="game-type-preview__box" x="12" y="14" width="42" height="24" rx="7" />
      <rect class="game-type-preview__blue" x="19" y="21" width="6" height="10" rx="3" />
      <rect class="game-type-preview__bar" x="29" y="23" width="17" height="6" rx="3" />

      <rect class="game-type-preview__box" x="12" y="48" width="42" height="24" rx="7" />
      <rect class="game-type-preview__green" x="19" y="55" width="6" height="10" rx="3" />
      <rect class="game-type-preview__bar" x="29" y="57" width="15" height="6" rx="3" />

      <rect class="game-type-preview__box" x="12" y="82" width="42" height="24" rx="7" />
      <rect class="game-type-preview__orange" x="19" y="89" width="6" height="10" rx="3" />
      <rect class="game-type-preview__bar" x="29" y="91" width="17" height="6" rx="3" />

      <rect class="game-type-preview__box" x="100" y="14" width="48" height="24" rx="7" />
      <rect class="game-type-preview__bar" x="109" y="23" width="30" height="6" rx="3" />

      <rect class="game-type-preview__box" x="100" y="48" width="48" height="24" rx="7" />
      <rect class="game-type-preview__bar" x="109" y="57" width="26" height="6" rx="3" />

      <rect class="game-type-preview__box" x="100" y="82" width="48" height="24" rx="7" />
      <rect class="game-type-preview__bar" x="109" y="91" width="32" height="6" rx="3" />

      <circle class="game-type-preview__blue" cx="54" cy="26" r="3.5" />
      <circle class="game-type-preview__blue" cx="100" cy="60" r="3.5" />
      <circle class="game-type-preview__green" cx="54" cy="60" r="3.5" />
      <circle class="game-type-preview__green" cx="100" cy="94" r="3.5" />
      <circle class="game-type-preview__orange" cx="54" cy="94" r="3.5" />
      <circle class="game-type-preview__orange" cx="100" cy="26" r="3.5" />
    </svg>

    <svg v-else-if="kind === 'truefalse'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="12" y="12" width="136" height="52" rx="7" />
      <rect class="game-type-preview__blue" x="22" y="23" width="5" height="30" rx="2.5" />
      <rect class="game-type-preview__bar" x="35" y="26" width="98" height="7" rx="3.5" />
      <rect class="game-type-preview__bar" x="35" y="41" width="68" height="7" rx="3.5" />

      <rect class="game-type-preview__green" x="12" y="72" width="64" height="36" rx="7" />
      <path class="game-type-preview__glyph" d="M35 90l6 6 12-13" />

      <rect class="game-type-preview__orange" x="84" y="72" width="64" height="36" rx="7" />
      <path class="game-type-preview__glyph" d="M110 84l12 12M122 84l-12 12" />
    </svg>

    <svg v-else-if="kind === 'fillblanks'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="12" y="12" width="136" height="60" rx="7" />
      <rect class="game-type-preview__bar" x="22" y="25" width="34" height="7" rx="3.5" />
      <rect class="game-type-preview__blue" x="62" y="21" width="34" height="15" rx="5" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="69" y="26" width="20" height="5" rx="2.5" />
      <rect class="game-type-preview__bar" x="102" y="25" width="36" height="7" rx="3.5" />

      <rect class="game-type-preview__bar" x="22" y="48" width="24" height="7" rx="3.5" />
      <rect class="game-type-preview__slot game-type-preview__slot--orange" x="52" y="44" width="38" height="15" rx="5" />
      <rect class="game-type-preview__bar" x="96" y="48" width="42" height="7" rx="3.5" />

      <rect class="game-type-preview__green" x="12" y="80" width="40" height="26" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="20" y="90" width="24" height="6" rx="3" />

      <rect class="game-type-preview__orange" x="60" y="80" width="40" height="26" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="68" y="90" width="24" height="6" rx="3" />

      <rect class="game-type-preview__box" x="108" y="80" width="40" height="26" rx="7" />
      <rect class="game-type-preview__bar" x="116" y="90" width="24" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'groupsort'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="34" y="12" width="92" height="26" rx="7" />
      <circle class="game-type-preview__orange" cx="47" cy="25" r="4.5" />
      <rect class="game-type-preview__bar" x="58" y="22" width="56" height="6" rx="3" />

      <path class="game-type-preview__guide" d="M64 41l-12 7M96 41l12 7" />

      <rect class="game-type-preview__box" x="12" y="52" width="64" height="56" rx="7" />
      <path class="game-type-preview__blue" d="M12 59a7 7 0 0 1 7-7h50a7 7 0 0 1 7 7v11H12Z" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="22" y="58.5" width="32" height="5" rx="2.5" />
      <rect class="game-type-preview__bar" x="22" y="78" width="42" height="6" rx="3" />
      <rect class="game-type-preview__bar" x="22" y="91" width="30" height="6" rx="3" />

      <rect class="game-type-preview__box" x="84" y="52" width="64" height="56" rx="7" />
      <path class="game-type-preview__green" d="M84 59a7 7 0 0 1 7-7h50a7 7 0 0 1 7 7v11H84Z" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="94" y="58.5" width="34" height="5" rx="2.5" />
      <rect class="game-type-preview__bar" x="94" y="78" width="38" height="6" rx="3" />
      <rect class="game-type-preview__bar" x="94" y="91" width="44" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'anagram'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="20" y="12" width="120" height="20" rx="7" />
      <circle class="game-type-preview__blue" cx="32" cy="22" r="4" />
      <rect class="game-type-preview__bar" x="42" y="19" width="84" height="6" rx="3" />

      <rect class="game-type-preview__green" x="16" y="42" width="28" height="28" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="25" y="53" width="10" height="6" rx="3" />

      <rect class="game-type-preview__green" x="50" y="42" width="28" height="28" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="59" y="53" width="10" height="6" rx="3" />

      <rect class="game-type-preview__slot game-type-preview__slot--blue" x="84" y="42" width="28" height="28" rx="7" />
      <rect class="game-type-preview__slot game-type-preview__slot--blue" x="118" y="42" width="28" height="28" rx="7" />

      <rect class="game-type-preview__orange" x="32" y="80" width="28" height="26" rx="7" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="41" y="90" width="10" height="6" rx="3" />

      <rect class="game-type-preview__box" x="66" y="82" width="28" height="26" rx="7" />
      <rect class="game-type-preview__bar" x="75" y="92" width="10" height="6" rx="3" />

      <rect class="game-type-preview__box" x="100" y="82" width="28" height="26" rx="7" />
      <rect class="game-type-preview__bar" x="109" y="92" width="10" height="6" rx="3" />
    </svg>

    <svg v-else-if="kind === 'flippairs'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box game-type-preview__box--green" x="16" y="14" width="38" height="42" rx="7" />
      <circle class="game-type-preview__green" cx="35" cy="35" r="8" />

      <rect class="game-type-preview__box game-type-preview__box--orange" x="61" y="14" width="38" height="42" rx="7" />
      <rect class="game-type-preview__orange" x="73" y="28" width="14" height="14" rx="3" transform="rotate(45 80 35)" />

      <rect class="game-type-preview__blue" x="106" y="14" width="38" height="42" rx="7" />
      <circle class="game-type-preview__back-dot" cx="125" cy="35" r="5" />

      <rect class="game-type-preview__blue" x="16" y="64" width="38" height="42" rx="7" />
      <circle class="game-type-preview__back-dot" cx="35" cy="85" r="5" />

      <rect class="game-type-preview__blue" x="61" y="64" width="38" height="42" rx="7" />
      <circle class="game-type-preview__back-dot" cx="80" cy="85" r="5" />

      <rect class="game-type-preview__box game-type-preview__box--green" x="106" y="64" width="38" height="42" rx="7" />
      <circle class="game-type-preview__green" cx="125" cy="85" r="8" />
    </svg>

    <svg v-else-if="kind === 'puzzle'" viewBox="0 0 160 120" fill="none">
      <g transform="translate(24 22) scale(.43)" stroke="#eef3fe" stroke-width="7" stroke-linejoin="round">
        <path class="game-type-preview__blue" :d="puzzlePiecePath(0, 2)" />
        <path class="game-type-preview__box" :d="puzzlePiecePath(1, 2)" />
        <path class="game-type-preview__green" :d="puzzlePiecePath(2, 2)" />
        <path class="game-type-preview__blue" :d="puzzlePiecePath(3, 2)" />
        <path class="game-type-preview__orange" :d="puzzlePiecePath(1, 2)" transform="translate(56 -22) rotate(12 150 50)" />
      </g>
    </svg>

    <svg v-else-if="kind === 'crossword'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="19" y="19" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="28" cy="28" r="2.5" />
      <rect class="game-type-preview__box" x="40" y="19" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="49" cy="28" r="2.5" />
      <rect class="game-type-preview__blue" x="61" y="19" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="70" cy="28" r="2.5" />
      <rect class="game-type-preview__box" x="82" y="19" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="91" cy="28" r="2.5" />

      <rect class="game-type-preview__blue" x="61" y="40" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="70" cy="49" r="2.5" />
      <rect class="game-type-preview__box" x="103" y="40" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="112" cy="49" r="2.5" />

      <rect class="game-type-preview__orange" x="61" y="61" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="70" cy="70" r="2.5" />
      <rect class="game-type-preview__green" x="82" y="61" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="91" cy="70" r="2.5" />
      <rect class="game-type-preview__green" x="103" y="61" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="112" cy="70" r="2.5" />
      <rect class="game-type-preview__green" x="124" y="61" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="133" cy="70" r="2.5" />

      <rect class="game-type-preview__blue" x="61" y="82" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="70" cy="91" r="2.5" />
      <rect class="game-type-preview__box" x="103" y="82" width="18" height="18" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="112" cy="91" r="2.5" />
    </svg>

    <svg v-else-if="kind === 'wordsearch'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="36" y="16" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="46" cy="26" r="2.5" />
      <rect class="game-type-preview__box" x="59" y="16" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="69" cy="26" r="2.5" />
      <rect class="game-type-preview__box" x="82" y="16" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="92" cy="26" r="2.5" />
      <rect class="game-type-preview__box" x="105" y="16" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="115" cy="26" r="2.5" />

      <rect class="game-type-preview__blue" x="36" y="39" width="66" height="20" rx="10" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="46" cy="49" r="2.5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="69" cy="49" r="2.5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="92" cy="49" r="2.5" />
      <rect class="game-type-preview__box" x="105" y="39" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="115" cy="49" r="2.5" />

      <rect class="game-type-preview__box" x="36" y="62" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="46" cy="72" r="2.5" />
      <rect class="game-type-preview__box" x="59" y="62" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="69" cy="72" r="2.5" />
      <rect class="game-type-preview__box" x="82" y="62" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="92" cy="72" r="2.5" />

      <rect class="game-type-preview__green" x="105" y="62" width="20" height="43" rx="10" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="115" cy="72" r="2.5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="115" cy="95" r="2.5" />

      <rect class="game-type-preview__orange" x="36" y="85" width="43" height="20" rx="10" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="46" cy="95" r="2.5" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="69" cy="95" r="2.5" />
      <rect class="game-type-preview__box" x="82" y="85" width="20" height="20" rx="5" />
      <circle class="game-type-preview__cell-dot" cx="92" cy="95" r="2.5" />
    </svg>

    <svg v-else-if="kind === 'rankorder'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="14" y="14" width="104" height="24" rx="7" />
      <circle class="game-type-preview__green" cx="28" cy="26" r="5.5" />
      <rect class="game-type-preview__bar" x="41" y="23" width="62" height="6" rx="3" />

      <rect class="game-type-preview__orange" x="20" y="48" width="104" height="24" rx="7" />
      <circle class="game-type-preview__bar game-type-preview__bar--on" cx="34" cy="60" r="5.5" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="47" y="57" width="64" height="6" rx="3" />

      <rect class="game-type-preview__box" x="14" y="82" width="104" height="24" rx="7" />
      <circle class="game-type-preview__blue" cx="28" cy="94" r="5.5" />
      <rect class="game-type-preview__bar" x="41" y="91" width="54" height="6" rx="3" />

      <path class="game-type-preview__link game-type-preview__link--blue" d="M139 28v64M132 35l7-7 7 7M132 85l7 7 7-7" />
    </svg>

    <svg v-else-if="kind === 'shortanswer'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="14" y="14" width="132" height="44" rx="7" />
      <rect class="game-type-preview__blue" x="24" y="24" width="5" height="24" rx="2.5" />
      <rect class="game-type-preview__bar" x="36" y="26" width="96" height="7" rx="3.5" />
      <rect class="game-type-preview__bar" x="36" y="40" width="66" height="7" rx="3.5" />

      <rect class="game-type-preview__box game-type-preview__box--blue" x="14" y="70" width="92" height="34" rx="7" />
      <rect class="game-type-preview__bar" x="26" y="84" width="44" height="6" rx="3" />
      <rect class="game-type-preview__orange" x="75" y="78" width="3.5" height="18" rx="1.75" />

      <rect class="game-type-preview__green" x="114" y="70" width="32" height="34" rx="7" />
      <path class="game-type-preview__glyph" d="M123 87l4.5 4.5 8.5-9.5" />
    </svg>

    <svg v-else-if="kind === 'missingletters'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="12" y="14" width="136" height="54" rx="7" />
      <rect class="game-type-preview__bar" x="22" y="37" width="16" height="8" rx="4" />
      <rect class="game-type-preview__slot game-type-preview__slot--orange" x="43" y="29" width="22" height="24" rx="6" />
      <rect class="game-type-preview__bar" x="70" y="37" width="24" height="8" rx="4" />
      <rect class="game-type-preview__blue" x="99" y="29" width="22" height="24" rx="6" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="110" cy="41" r="3" />
      <rect class="game-type-preview__bar" x="126" y="37" width="12" height="8" rx="4" />

      <rect class="game-type-preview__blue" x="22" y="78" width="32" height="28" rx="7" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="38" cy="92" r="3.5" />

      <rect class="game-type-preview__box" x="64" y="78" width="32" height="28" rx="7" />
      <circle class="game-type-preview__cell-dot" cx="80" cy="92" r="3.5" />

      <rect class="game-type-preview__green" x="106" y="78" width="32" height="28" rx="7" />
      <circle class="game-type-preview__cell-dot game-type-preview__cell-dot--on" cx="122" cy="92" r="3.5" />
    </svg>

    <svg v-else-if="kind === 'combo'" viewBox="0 0 160 120" fill="none">
      <rect class="game-type-preview__box" x="14" y="14" width="62" height="42" rx="7" />
      <rect class="game-type-preview__bar" x="22" y="23" width="38" height="6" rx="3" />
      <rect class="game-type-preview__blue" x="22" y="35" width="46" height="12" rx="5" />
      <rect class="game-type-preview__bar game-type-preview__bar--on" x="29" y="39" width="24" height="4" rx="2" />

      <rect class="game-type-preview__green" x="84" y="14" width="29" height="42" rx="7" />
      <path class="game-type-preview__glyph game-type-preview__glyph--sm" d="M93 35l4 4 7-8" />
      <rect class="game-type-preview__orange" x="117" y="14" width="29" height="42" rx="7" />
      <path class="game-type-preview__glyph game-type-preview__glyph--sm" d="M127 30l9 10M136 30l-9 10" />

      <rect class="game-type-preview__box game-type-preview__box--blue" x="14" y="64" width="62" height="42" rx="7" />
      <rect class="game-type-preview__bar" x="23" y="82" width="28" height="6" rx="3" />
      <rect class="game-type-preview__orange" x="56" y="76" width="3.5" height="18" rx="1.75" />

      <rect class="game-type-preview__box" x="84" y="64" width="62" height="42" rx="7" />
      <rect class="game-type-preview__blue" x="92" y="72" width="46" height="7" rx="3.5" />
      <rect class="game-type-preview__green" x="92" y="82" width="34" height="7" rx="3.5" />
      <rect class="game-type-preview__orange" x="92" y="92" width="40" height="7" rx="3.5" />
    </svg>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { assertNever, puzzlePiecePath } from '@/shared'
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
    case 'missingletters':
    case 'puzzle':
    case 'combo':
      return props.type
    default:
      return assertNever(props.type)
  }
})
</script>

<style scoped lang="scss">
.game-type-preview {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-m);
  background: linear-gradient(155deg, #eef3fe 0%, #e2ebfc 100%);
  box-shadow: inset 0 0 0 1px rgb(var(--rgb-blue) / 0.12);

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.game-type-preview__box,
.game-type-preview__blue,
.game-type-preview__green,
.game-type-preview__orange {
  filter: drop-shadow(0 1.5px 1.5px rgb(var(--rgb-blue) / 0.16));
}

.game-type-preview__box {
  fill: var(--color-white);
}

.game-type-preview__box--blue {
  stroke: var(--color-blue);
  stroke-width: 2;
}

.game-type-preview__box--green {
  stroke: var(--color-green);
  stroke-width: 2;
}

.game-type-preview__box--orange {
  stroke: var(--color-orange);
  stroke-width: 2;
}

.game-type-preview__blue {
  fill: var(--color-blue);
}

.game-type-preview__green {
  fill: var(--color-green);
}

.game-type-preview__orange {
  fill: var(--color-orange);
}

.game-type-preview__slot {
  stroke-width: 2;
  stroke-dasharray: 4 3;
}

.game-type-preview__slot--blue {
  fill: rgb(var(--rgb-blue) / 0.1);
  stroke: rgb(var(--rgb-blue) / 0.55);
}

.game-type-preview__slot--orange {
  fill: rgb(var(--rgb-orange) / 0.14);
  stroke: var(--color-orange);
}

.game-type-preview__bar {
  fill: rgb(var(--rgb-night) / 0.2);
}

.game-type-preview__bar--on {
  fill: rgb(var(--rgb-white) / 0.88);
}

.game-type-preview__back-dot {
  fill: rgb(var(--rgb-white) / 0.35);
}

.game-type-preview__cell-dot {
  fill: rgb(var(--rgb-night) / 0.24);
}

.game-type-preview__cell-dot--on {
  fill: rgb(var(--rgb-white) / 0.9);
}

.game-type-preview__link {
  fill: none;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.game-type-preview__link--blue {
  stroke: var(--color-blue);
}

.game-type-preview__link--green {
  stroke: var(--color-green);
}

.game-type-preview__link--orange {
  stroke: var(--color-orange);
}

.game-type-preview__guide {
  fill: none;
  stroke: rgb(var(--rgb-night) / 0.28);
  stroke-width: 2.5;
  stroke-linecap: round;
}

.game-type-preview__glyph {
  fill: none;
  stroke: var(--color-white);
  stroke-width: 3.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.game-type-preview__glyph--sm {
  stroke-width: 3;
}
</style>
