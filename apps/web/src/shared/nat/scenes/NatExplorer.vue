<template>
  <NatRobot
    class="nat-explorer"
    :class="{ 'nat-explorer--tab-hidden': isTabHidden }"
    :label="t('library.natExplorerLabel')"
    view-box="-45 -30 600 600"
    :follows-cursor="followsCursor"
    manual-joy
    @press="inspectNext('manual')"
  >
    <template #defs>
      <radialGradient :id="ids.dome" cx=".35" cy=".2" r=".76">
        <stop stop-color="var(--color-white)" />
        <stop offset=".31" stop-color="var(--color-orange-light)" />
        <stop offset=".77" stop-color="var(--color-orange)" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </radialGradient>

      <linearGradient :id="ids.chrome">
        <stop stop-color="var(--color-text-muted)" />
        <stop offset=".18" stop-color="var(--nat-glass-blue)" />
        <stop offset=".4" stop-color="var(--color-white)" />
        <stop offset=".77" stop-color="var(--color-night-text)" />
        <stop offset="1" stop-color="var(--color-text-muted)" />
      </linearGradient>
      <radialGradient :id="ids.cobalt" cx=".26" cy=".16" r=".86">
        <stop stop-color="var(--nat-glass-blue)" />
        <stop offset=".25" stop-color="var(--color-blue-light)" />
        <stop offset=".62" stop-color="var(--color-blue)" />
        <stop offset="1" stop-color="var(--color-blue-dark)" />
      </radialGradient>

      <radialGradient :id="ids.leaf" cx=".28" cy=".35" r=".74">
        <stop stop-color="var(--color-white)" />
        <stop offset=".29" stop-color="var(--color-green-light)" />
        <stop offset=".73" stop-color="var(--color-green)" />
        <stop offset="1" stop-color="var(--color-green-dark)" />
      </radialGradient>
      <linearGradient :id="ids.blueEdge" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="var(--color-blue-light)" />
        <stop offset=".4" stop-color="var(--color-blue)" />
        <stop offset="1" stop-color="var(--color-blue-dark)" />
      </linearGradient>
      <path :id="ids.star" d="M0-22Q3-3 20 0Q3 3 0 22Q-3 3-20 0Q-3-3 0-22Z" />

      <linearGradient :id="ids.lens" x2=".8" y2="1">
        <stop stop-color="var(--color-white)" stop-opacity=".62" />
        <stop offset=".53" stop-color="var(--color-blue-light)" stop-opacity=".07" />
        <stop offset="1" stop-color="var(--color-blue)" stop-opacity=".4" />
      </linearGradient>
      <linearGradient :id="ids.grip"><stop stop-color="var(--color-blue-dark)" />
      <stop offset=".29" stop-color="var(--color-blue-light)" />
      <stop offset=".59" stop-color="var(--color-blue)" />
      <stop offset="1" stop-color="var(--color-blue-dark)" /></linearGradient>
      <clipPath :id="ids.glass"><circle cx="302" cy="279" r="77" /></clipPath>

      <radialGradient :id="ids.ocean" cx=".28" cy=".2" r=".82">
        <stop stop-color="var(--nat-glass-blue)" />
        <stop offset=".19" stop-color="var(--color-blue)" />
        <stop offset=".43" stop-color="var(--color-blue)" />
        <stop offset=".74" stop-color="var(--color-blue-dark)" />
        <stop offset=".9" stop-color="var(--color-blue-dark)" />
        <stop offset="1" stop-color="var(--color-blue)" />
      </radialGradient>
      <radialGradient :id="ids.terrain" gradientUnits="userSpaceOnUse" cx="-25" cy="-35" r="95">
        <stop stop-color="var(--color-white)" />
        <stop offset=".29" stop-color="var(--color-green-light)" />
        <stop offset=".66" stop-color="var(--color-green)" />
        <stop offset=".87" stop-color="var(--color-green-dark)" />
        <stop offset="1" stop-color="var(--color-green-light)" />
      </radialGradient>
      <radialGradient :id="ids.atmosphere">
        <stop offset=".7" stop-color="var(--nat-glass-blue)" stop-opacity="0" />
        <stop offset=".91" stop-color="var(--nat-glass-blue)" stop-opacity=".12" />
        <stop offset=".976" stop-color="var(--nat-glass-blue)" stop-opacity=".68" />
        <stop offset="1" stop-color="var(--color-white)" />
      </radialGradient>
      <radialGradient :id="ids.sun">
        <stop stop-color="var(--color-white)" />
        <stop offset=".23" stop-color="var(--color-white)" stop-opacity=".94" />
        <stop offset=".67" stop-color="var(--color-white)" stop-opacity=".25" />
        <stop offset="1" stop-color="var(--color-white)" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="ids.bounce">
        <stop stop-color="var(--color-white)" />
        <stop offset=".5" stop-color="var(--nat-glass-blue)" stop-opacity=".68" />
        <stop offset="1" stop-color="var(--color-blue-light)" stop-opacity="0" />
      </radialGradient>
      <clipPath :id="ids.earthClip"><circle r="60" /></clipPath>

      <linearGradient :id="ids.glassBody">
        <stop stop-color="var(--color-blue-light)" />
        <stop offset=".055" stop-color="var(--color-white)" />
        <stop offset=".14" stop-color="var(--nat-glass-blue)" />
        <stop offset=".3" stop-color="var(--nat-glass-blue)" />
        <stop offset=".54" stop-color="var(--nat-glass-blue)" />
        <stop offset=".78" stop-color="var(--color-blue-light)" />
        <stop offset=".94" stop-color="var(--color-white)" />
        <stop offset="1" stop-color="var(--color-blue)" />
      </linearGradient>
      <linearGradient :id="ids.tube">
        <stop stop-color="var(--color-blue-light)" />
        <stop offset=".08" stop-color="var(--color-white)" />
        <stop offset=".32" stop-color="var(--nat-glass-blue)" />
        <stop offset=".6" stop-color="var(--nat-glass-blue)" />
        <stop offset=".85" stop-color="var(--color-blue-light)" />
        <stop offset=".96" stop-color="var(--color-white)" />
      </linearGradient>
      <linearGradient :id="ids.rim" x2="0" y2="1">
        <stop stop-color="var(--color-white)" />
        <stop offset=".42" stop-color="var(--nat-glass-blue)" />
        <stop offset=".78" stop-color="var(--color-blue-light)" />
        <stop offset="1" stop-color="var(--color-blue)" />
      </linearGradient>
      <linearGradient :id="ids.neck" x2="0" y2="1">
        <stop stop-color="var(--color-blue-dark)" />
        <stop offset=".56" stop-color="var(--color-blue-light)" />
        <stop offset="1" stop-color="var(--color-white)" />
      </linearGradient>
      <radialGradient :id="ids.juice" cx=".55" cy="1.02" r=".99">
        <stop stop-color="var(--color-white)" />
        <stop offset=".24" stop-color="var(--color-orange-light)" />
        <stop offset=".56" stop-color="var(--color-orange)" />
        <stop offset=".82" stop-color="var(--color-orange-dark)" />
        <stop offset="1" stop-color="var(--color-orange)" />
      </radialGradient>
      <linearGradient :id="ids.surface" x2="0" y2="1">
        <stop stop-color="var(--color-orange)" />
        <stop offset=".57" stop-color="var(--color-orange-light)" />
        <stop offset="1" stop-color="var(--color-white)" />
      </linearGradient>
      <radialGradient :id="ids.pearl" cx=".3" cy=".17" r=".84">
        <stop stop-color="var(--color-white)" />
        <stop offset=".23" stop-color="var(--color-white)" />
        <stop offset=".57" stop-color="var(--color-orange)" />
        <stop offset=".8" stop-color="var(--color-orange-dark)" />
        <stop offset="1" stop-color="var(--color-orange-light)" />
      </radialGradient>
      <path :id="ids.vessel" d="M-19-65V-29Q-19-24-23-18L-54 42C-66 66-34 74 0 74S66 66 54 42L23-18Q19-24 19-29V-65Z" />
      <clipPath :id="ids.inside"><path d="M-15-58V-27Q-15-22-20-15L-50 44C-59 64-29 69 0 69S59 64 50 44L20-15Q15-22 15-27V-58Z" /></clipPath>
      <g :id="ids.pearlBubble">
        <circle r="8" :fill="fills.pearl" stroke="var(--color-white)" stroke-width=".8" />
        <ellipse cx="-2.7" cy="-4" rx="2.7" ry="1.35" fill="var(--color-white)" transform="rotate(-27 -2.7 -4)" />
        <path d="M2 6Q5 5 6 2" fill="none" stroke="var(--color-white)" stroke-linecap="round" stroke-width="1.2" opacity=".8" />
      </g>

      <g :id="ids.atom">
        <g class="nat-explorer__atom">
          <g fill="none" :stroke="fills.blueEdge" stroke-width="6.8">
            <ellipse rx="67" ry="25" />
            <ellipse rx="67" ry="25" transform="rotate(60)" />
            <ellipse rx="67" ry="25" transform="rotate(-60)" />
          </g>
          <circle r="15" :fill="fills.dome" />
          <circle cx="67" r="10" :fill="fills.cobalt" />
          <circle cx="-33.5" cy="-58" r="9" :fill="fills.cobalt" />
          <circle cx="-33.5" cy="58" r="9" :fill="fills.cobalt" />
        </g>
      </g>
      <g :id="ids.cube">
        <path d="M-41 -25L0 -47L41 -25V21L0 47L-41 21Z" :fill="fills.leaf" stroke="var(--color-green)" stroke-width="5" stroke-linejoin="round" />
        <path d="M0 0L42 -25V21L0 47Z" fill="var(--color-green-dark)" />
        <path d="M0 0L-41 -25L0 -47L41 -25Z" fill="var(--color-green-light)" />
        <path d="M-34 -21L0 0L34 -21M0 0V37" fill="none" stroke="var(--color-white)" opacity=".58" stroke-width="4" stroke-linecap="round" />
      </g>
      <g :id="ids.earth">
        <circle r="60" :fill="fills.ocean" />
        <g :clip-path="fills.earthClip">
          <g class="nat-explorer__land" :fill="fills.terrain" stroke="var(--color-green-light)" stroke-opacity=".6" stroke-width=".72" stroke-linejoin="round">
            <path d="M-46-57Q-36-63-22-60L-15-54L-9-56L-7-51L-12-47L-5-42L0-46L-3-50L5-51L10-44L7-38L12-34L17-33L14-29L9-30L4-26L-2-26L-4-22L-7-20Q-11-18-11-13L-7-9L-8-7L-12-9L-15-14L-22-14L-25-10L-24-6L-20-5L-17-8L-14-7L-15-4L-10-2L-7 2L-3 3L-2 6L-8 5L-13 1L-18 0L-25-4L-31-8L-34-16L-37-19L-34-12L-33-10L-37-14L-41-22Q-42-32-37-38L-34-43L-39-47L-45-44Z" />
            <path d="M-4 4Q0 1 4 5L12 7L16 11L27 15Q30 18 26 23L22 26L20 33L16 36L11 38L7 43L3 44L1 49L-5 53L-5 56L-9 53L-8 46L-6 39L-5 32L-5 27L-10 23L-14 16L-12 11Z" />
            <path d="M12-57L31-56L30-51L23-46L22-42L17-44L15-50ZM-19-56L-11-59L-9-54L-15-52ZM-6-4L0-4L4-2L0-2ZM6 0L10 1L8 2Z" />
            <path d="M51-38L56-36L53-29L57-25L56-18L64-22L71 22L57 23L53 14L48 14L42 11L40 4L43-2L45-9L51-15L56-14L55-20L49-19L49-24L53-28Z" />
          </g>
        </g>
        <circle r="60" :fill="fills.atmosphere" />
        <ellipse cx="-32" cy="-34" rx="18" ry="10" transform="rotate(-46 -32 -34)" :fill="fills.sun" />
        <ellipse cx="-48" cy="14" rx="6" ry="19" transform="rotate(-18 -48 14)" :fill="fills.bounce" opacity=".84" />
        <ellipse cx="22" cy="-49" rx="11" ry="4" transform="rotate(26 22 -49)" :fill="fills.sun" opacity=".6" />
      </g>
      <g :id="ids.flask">
        <use :href="`#${ids.vessel}`" :fill="fills.glassBody" stroke="var(--color-blue)" stroke-width="2.8" />
        <g :clip-path="fills.inside">
          <path d="M-19-64H19V-28L25-13Q0-24-25-13L-19-28Z" :fill="fills.tube" />
          <g class="nat-explorer__fluid">
            <path d="M-57 9Q-14 3 0 6T57 8V77H-57Z" :fill="fills.juice" />
            <ellipse cy="7" rx="33" ry="6.8" :fill="fills.surface" stroke="var(--color-white)" stroke-width="1.2" />
            <ellipse cx="9" cy="63" rx="36" ry="3" :fill="fills.sun" opacity=".67" />
          </g>
          <g transform="translate(-18 38) scale(.93)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__bubble" style="animation-delay: -.51s" /></g>
          <g transform="translate(11 34) scale(.93)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__bubble" style="animation-delay: -1.55s" /></g>
          <g transform="translate(26 39) scale(.69)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__bubble" style="animation-delay: -.22s" /></g>
          <g transform="translate(-2 39) scale(.7)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__bubble" style="animation-delay: -.31s" /></g>
          <g transform="translate(3 5) scale(1.12)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__vapor" style="animation-delay: -.62s" /></g>
          <g transform="translate(-7 -3) scale(.69)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__vapor" style="animation-delay: -1.2s" /></g>
          <g transform="translate(5 -21) scale(.69)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__vapor" style="animation-delay: -1.94s" /></g>
          <g transform="translate(-3 -21) scale(.4)"><use :href="`#${ids.pearlBubble}`" class="nat-explorer__vapor" style="animation-delay: -.5s" /></g>
          <path d="M-15-60L-15-28Q-15-24-21-13L-46 37Q-50 47-42 50Q-36 52-33 42L-12-9Q-7-21-7-29V-60Z" fill="var(--color-white)" opacity=".58" />
          <path d="M11-58V-29Q11-23 16-14L44 43" stroke="var(--color-white)" stroke-width="3.5" opacity=".53" fill="none" stroke-linecap="round" />
          <path d="M-41 59Q-4 74 40 60" fill="none" stroke="var(--color-white)" stroke-width="2.4" stroke-linecap="round" opacity=".83" />
        </g>
        <path d="M-18-58V-29L-20-24L-51 40M52 44L21-21" fill="none" stroke="var(--color-white)" opacity=".9" stroke-width="1.8" />
        <ellipse cy="-58" rx="20" ry="5" fill="var(--color-blue)" opacity=".47" />
        <rect x="-28" y="-75" width="56" height="19" rx="10" :fill="fills.rim" stroke="var(--color-blue-light)" stroke-width="1.4" />
        <ellipse cy="-69" rx="24.5" ry="7.6" fill="var(--color-white)" stroke="var(--nat-glass-blue)" stroke-width="1" />
        <ellipse cy="-69" rx="19" ry="5.6" :fill="fills.neck" />
        <ellipse cx="-18" cy="-64" rx="7" ry="6" :fill="fills.sun" />
      </g>
      <linearGradient :id="ids.sky" x2="0" y2="1">
        <stop stop-color="var(--color-blue-light)" />
        <stop offset=".5" stop-color="var(--nat-glass-blue)" />
        <stop offset="1" stop-color="var(--color-white)" />
      </linearGradient>
      <linearGradient :id="ids.sand" x2="0" y2="1">
        <stop stop-color="var(--color-white)" />
        <stop offset="1" stop-color="var(--color-orange-light)" />
      </linearGradient>
      <path :id="ids.claw" d="M0 14C-15 13-21-5-7-17L-2-3L10-15C20-1 14 13 0 14Z" :fill="fills.dome" stroke="var(--color-orange-dark)" stroke-width="2.5" stroke-linejoin="round" />
      <linearGradient :id="ids.plumeLight" x1=".13" y1=".85" x2=".85" y2=".04">
        <stop stop-color="var(--color-blue-dark)" />
        <stop offset=".36" stop-color="var(--color-blue)" />
        <stop offset=".73" stop-color="var(--color-blue-light)" />
        <stop offset="1" stop-color="var(--nat-glass-blue)" />
      </linearGradient>
      <linearGradient :id="ids.plumeDark" x2=".33" y2="1">
        <stop stop-color="var(--color-blue-light)" />
        <stop offset=".46" stop-color="var(--color-blue)" />
        <stop offset=".89" stop-color="var(--color-blue-dark)" />
        <stop offset="1" stop-color="var(--color-text)" />
      </linearGradient>
      <linearGradient :id="ids.nib" x2=".48" y2=".87">
        <stop stop-color="var(--color-orange-dark)" />
        <stop offset=".32" stop-color="var(--color-orange-light)" />
        <stop offset=".5" stop-color="var(--color-white)" />
        <stop offset=".64" stop-color="var(--color-orange-light)" />
        <stop offset="1" stop-color="var(--color-orange-dark)" />
      </linearGradient>
      <g :id="ids.quill">
        <path d="M33 -20 C31 -46 48 -66 66 -76 L60 -57 L75 -82 Q88 -90 106 -94 L100 -84 L115 -96 C133 -101 155 -96 175 -101 C154 -78 148 -63 125 -49 L97 -46 L115 -41 Q100 -31 79 -28 L67 -31 L72 -26 Q50 -19 33 -20Z" :fill="fills.plumeDark" />
        <path d="M33 -20 C31 -46 48 -66 66 -76 L60 -57 L75 -82 Q88 -90 106 -94 L100 -84 L115 -96 C133 -101 155 -96 175 -101 Q91 -68 33 -20Z" :fill="fills.plumeLight" />
        <path d="M39 -37Q48 -61 61 -68 Q51 -55 39 -37 M71 -65Q80 -84 99 -89 Q81 -79 71 -65 M111 -86Q124 -96 150 -96 Q125 -94 111 -86" fill="var(--color-white)" opacity=".55" />
        <path d="M71 -46Q102 -46 119 -58 M103 -66Q130 -69 147 -82 M47 -30Q54 -30 62 -32" fill="none" stroke="var(--color-blue-light)" stroke-width="2.5" stroke-linecap="round" opacity=".72" />
        <path d="M18 -11 Q93 -73 163 -96 Q94 -67 21 -5Z" fill="var(--color-blue-dark)" />
        <path d="M18 -14 Q91 -74 164 -97 Q94 -68 21 -7Z" fill="var(--color-white)" />
        <g transform="rotate(-38)">
          <path d="M0 0 L21 -11 L36 -6 L36 6 L21 11 Z" :fill="fills.nib" stroke="var(--color-orange-dark)" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M0 0H19" stroke="var(--color-text)" stroke-width="1.5" />
          <circle cx="18" r="2.5" fill="var(--color-text)" />
          <rect x="30" y="-8" width="12" height="16" rx="3" :fill="fills.nib" stroke="var(--color-orange-dark)" stroke-width="1.2" />
        </g>
      </g>
    </template>

    <template #scene>
      <g ref="objects" class="nat-explorer__objects" :style="{ opacity: 1 - zoom * 0.7 }">
        <g
          v-for="item in ITEMS"
          :key="item.name"
          :transform="item.home"
          :visibility="active === item ? 'hidden' : 'inherit'"
        >
          <g class="nat-explorer__float" :style="{ animationDelay: item.delay }">
            <use :href="`#${ids[item.name]}`" />
          </g>
        </g>
      </g>
      <g transform="translate(157 65) scale(.76)"><use :href="`#${ids.star}`" fill="var(--color-orange-light)" class="nat-explorer__spark" /></g>
      <g transform="translate(57 254) scale(.73)"><use :href="`#${ids.star}`" fill="var(--color-blue-light)" class="nat-explorer__spark nat-explorer__spark--two" /></g>
      <g transform="translate(351 477) scale(.94)"><use :href="`#${ids.star}`" fill="var(--color-green-light)" class="nat-explorer__spark nat-explorer__spark--three" /></g>
      <circle cx="142" cy="436" r="8" :fill="fills.dome" />
    </template>

    <template #back>
      <path
        class="nat-explorer__spring"
        :d="ANTENNA_SPRING"
        fill="none"
        stroke="#A7B0C8"
        stroke-width="5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <ellipse cx="255" cy="143" rx="23" ry="10" :fill="fills.chrome" />
      <circle cx="255" cy="58" r="22" :fill="fills.dome" />
      <ellipse cx="249" cy="48" rx="7" ry="4" fill="var(--color-white)" opacity=".7" transform="rotate(-26 249 48)" />
    </template>

    <template #glasses>
      <g ref="lens" transform="translate(348 272)">
        <g :transform="lensTransform">
          <g transform="translate(-302 -279)">
            <g :transform="`translate(302 279) rotate(-32) scale(${1 - zoom * 0.3})`">
              <rect x="-15" y="81" width="30" height="70" rx="9" :fill="fills.chrome" />
              <rect x="-24" y="120" width="48" height="134" rx="23" :fill="fills.grip" />
              <rect x="-26" y="121" width="52" height="15" rx="7" :fill="fills.dome" />
              <path d="M-12 148V235" stroke="var(--color-white)" stroke-width="5" stroke-linecap="round" opacity=".3" />
            </g>
            <circle cx="304" cy="284" r="89" fill="none" stroke="var(--color-blue-dark)" stroke-width="19" />
            <circle cx="302" cy="279" r="83" :fill="fills.lens" stroke="var(--color-white)" stroke-width="9" />
            <circle cx="302" cy="279" r="89" fill="none" :stroke="fills.cobalt" stroke-width="16" />
            <path d="M225 229Q267 163 340 195" stroke="var(--color-white)" stroke-linecap="round" fill="none" stroke-width="4" opacity=".63" />
            <path d="M241 250Q267 205 311 211Q257 228 253 257Q230 284 241 250Z" fill="var(--color-white)" opacity=".47" />
          </g>
          <circle r="78" fill="var(--color-white)" :opacity="zoom" />
          <g
            v-if="active?.name === 'quill'"
            :opacity="zoom"
            fill="none"
            stroke="var(--color-blue-dark)"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-dasharray="1"
          >
            <path
              ref="letter"
              d="M-35 42 L0 -42 L35 42"
              pathLength="1"
              :stroke-dashoffset="1 - mainStroke"
              stroke-width="6.8"
            />
            <path
              ref="crossbar"
              d="M-22 11 H22"
              pathLength="1"
              :stroke-dashoffset="1 - crossStroke"
              stroke-width="5.8"
            />
          </g>
        </g>
        <use
          v-if="active"
          :href="`#${ids[active.name]}`"
          :transform="active.name === 'quill' ? quillTransform : itemTransform"
          :opacity="1 - detailOpacity"
          class="nat-explorer__sample"
        />
        <g
          v-if="detailOpacity && active?.name === 'cube'"
          :transform="itemTransform"
          :opacity="detailOpacity"
          fill="none"
          stroke-linejoin="round"
          stroke-linecap="round"
        >
          <path :d="cube.back" stroke="var(--color-green-light)" stroke-width="3.5" stroke-dasharray="5 6" />
          <path :d="cube.front" stroke="var(--color-green-dark)" stroke-width="5.5" />
        </g>
        <g :transform="lensTransform">
          <g transform="translate(-302 -279)">
            <g v-if="detailOpacity" :clip-path="fills.glass" :opacity="detailOpacity">
              <g v-if="active?.name === 'earth'" transform="translate(302 279)">
                <rect x="-80" y="-80" width="160" height="90" :fill="fills.sky" />
                <circle cx="30" cy="-44" r="13" :fill="fills.dome" />
                <rect x="-80" y="6" width="160" height="76" :fill="fills.blueEdge" />
                <g class="nat-explorer__waves" stroke="var(--color-white)" stroke-linecap="round" stroke-width="3" fill="none" opacity=".8">
                  <path d="M-89 16q9 5 18 0t18 0M48 13q9 5 18 0t18 0M-66 59q10 5 20 0t20 0M-18 66q10 5 20 0t20 0M36 55q10 5 20 0t20 0" />
                </g>
                <ellipse cy="34" rx="72" ry="23" :fill="fills.sand" stroke="var(--color-white)" stroke-width="2" />
                <path d="M-53 24Q-43-4-38-37Q-36-3-43 24Z" fill="var(--color-orange-dark)" />
                <path d="M-37-37Q-61-53-71-25Q-57-33-40-33Q-61-29-58-9Q-49-24-36-32Q-21-31-16-19Q-13-38-32-38Q-17-48-4-43Q-16-63-36-41Q-36-60-54-59Q-41-50-37-37Z" :fill="fills.leaf" />
                <g transform="translate(5 21)" stroke-linecap="round">
                  <ellipse cy="21" rx="35" ry="5" fill="var(--color-orange-dark)" opacity=".27" />
                  <g v-for="side in [-1, 1]" :key="side" :transform="`scale(${side} 1)`">
                    <path d="M19 4Q36 3 39 15M14 9Q29 11 29 20M9 10Q18 14 18 21" fill="none" stroke="var(--color-orange-dark)" stroke-width="5" />
                    <g :class="{ 'nat-explorer__wave-claw': side === 1 }">
                      <path d="M20 1Q39 0 43-18" fill="none" stroke="var(--color-orange-dark)" stroke-width="7" />
                      <use :href="`#${ids.claw}`" transform="translate(43 -19) rotate(25)" />
                    </g>
                  </g>
                  <ellipse rx="27" ry="18" :fill="fills.dome" stroke="var(--color-orange-dark)" stroke-width="2" />
                  <g v-for="x in [-12, 12]" :key="x" :transform="`translate(${x} -16)`">
                    <circle r="10" fill="var(--color-white)" stroke="var(--color-orange)" stroke-width="3" />
                    <circle r="5.6" fill="var(--color-text)" />
                    <circle cx="-1" cy="-2" r="1.8" fill="var(--color-white)" />
                  </g>
                  <path d="M-8 2Q0 12 8 2" fill="none" stroke="var(--color-text)" stroke-width="3.5" />
                </g>
              </g>
              <g v-else-if="active?.name === 'flask'" transform="translate(302 279)">
                <g class="nat-explorer__molecule">
                  <path d="M-43-31L0 14L43-31" fill="none" stroke="var(--color-blue-dark)" stroke-width="12" />
                  <path d="M-43-33L0 12L43-33" fill="none" stroke="var(--color-blue-light)" stroke-width="5" />
                  <circle cx="-43" cy="-31" r="19" :fill="fills.cobalt" />
                  <circle cx="43" cy="-31" r="19" :fill="fills.cobalt" />
                  <circle cy="14" r="39" :fill="fills.dome" />
                  <g class="nat-explorer__molecule-eyes">
                    <g fill="var(--color-white)" stroke="var(--color-text)" stroke-width="1.8">
                      <circle cx="-16" cy="10" r="14" />
                      <circle cx="16" cy="10" r="14" />
                    </g>
                    <g fill="var(--color-text)">
                      <circle cx="-12.4" cy="2.8" r="5.1" />
                      <circle cx="10.4" cy="14.5" r="5.3" />
                    </g>
                    <circle cx="-14" cy="1" r="1.3" fill="var(--color-white)" />
                    <circle cx="8.8" cy="12.7" r="1.3" fill="var(--color-white)" />
                  </g>
                  <path
                    class="nat-explorer__molecule-tongue"
                    d="M7 32C11 31 16 28 19 27C22 33 24 38 22 43C20 47 16 49 12 47C7 44 5 38 7 32Z"
                    fill="#F176A0"
                    stroke="var(--color-text)"
                    stroke-width="1.7"
                    stroke-linejoin="round"
                  />
                  <path d="M13 33Q16 36 17 42" fill="none" stroke="#A34569" stroke-width="1.35" stroke-linecap="round" />
                  <path
                    class="nat-explorer__molecule-smile"
                    d="M-19 26Q-1 40 20 26"
                    fill="none"
                    stroke="var(--color-text)"
                    stroke-width="3.1"
                    stroke-linecap="round"
                  />
                </g>
              </g>
            </g>
            <g :clip-path="fills.glass"><path class="nat-explorer__glint" d="M308 186L352 190L266 371H226Z" fill="var(--color-white)" opacity=".22" /></g>
          </g>
        </g>
      </g>
    </template>
  </NatRobot>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useId } from 'vue'
import { useI18n } from '#imports'
import NatRobot from '../NatRobot.vue'
import { playExplorerSound } from '../lib/natSounds'
import { zigzag } from '../lib/spring'
import { useFrameLoop } from '../lib/useFrameLoop'

withDefaults(defineProps<{ followsCursor?: boolean }>(), { followsCursor: true })

const ANTENNA_SPRING = zigzag(255, 143, 58, 4, 18)
const LENS = { x: 40, y: -20, idleScale: 0.71, zoomScale: 1.34 }
const ITEMS = [
  { name: 'atom', home: 'translate(62 122)', delay: '0s', scale: 1.34 },
  { name: 'cube', home: 'translate(36 372) rotate(-13) scale(1.08)', delay: '-1.6s', scale: 1.9 },
  { name: 'earth', home: 'translate(442 116)', delay: '-3.8s', scale: 1.7 },
  { name: 'flask', home: 'translate(504 301) rotate(13)', delay: '-0.8s', scale: 1.25 },
  { name: 'quill', home: 'translate(166 542)', delay: '-1.6s', scale: LENS.zoomScale },
] as const
const AUTO_PAUSE_MS = 1000
const FLIGHT_MS = 480
const INSPECT_MS = 1200
const GREETING_MS = 1800
const WRITE_MS = 2400
const QUILL = { mainEnd: 0.52, crossStart: 0.62, crossEnd: 0.8, lift: 18, tilt: -13, scale: 0.49 }
const FULL_TURN = 360
const DETAIL_START = 0.82
const CUBE_TURN = Math.PI / 9
const CUBE_RADIUS_X = 41
const CUBE_RADIUS_Y = 23

const { t } = useI18n()
const uid = useId()
const names = [
  'dome', 'chrome', 'cobalt', 'leaf', 'blueEdge', 'star', 'lens', 'grip', 'glass',
  'ocean', 'terrain', 'atmosphere', 'sun', 'bounce', 'earthClip', 'glassBody', 'tube',
  'rim', 'neck', 'juice', 'surface', 'pearl', 'vessel', 'inside', 'pearlBubble',
  'sky', 'sand', 'claw',
  'atom', 'cube', 'earth', 'flask', 'quill', 'plumeLight', 'plumeDark', 'nib',
] as const
const ids = Object.fromEntries(names.map((name) => [name, uid + '-' + name])) as Record<typeof names[number], string>
const fills = Object.fromEntries(names.map((name) => [name, 'url(#' + ids[name] + ')'])) as typeof ids

const objects = ref<SVGGElement | null>(null)
const lens = ref<SVGGElement | null>(null)
const active = shallowRef<typeof ITEMS[number]>()
const isTabHidden = ref(false)
const zoom = ref(0)
const itemTransform = ref('')
const letter = ref<SVGPathElement | null>(null)
const crossbar = ref<SVGPathElement | null>(null)
const writing = ref(0)
const mainStroke = computed(() => strokeProgress(0, QUILL.mainEnd))
const crossStroke = computed(() => strokeProgress(QUILL.crossStart, QUILL.crossEnd))

function strokeProgress(start: number, end: number) {
  return ease(Math.min(1, Math.max(0, (writing.value - start) / (end - start))))
}

const letterLength = computed(() => letter.value?.getTotalLength() ?? 0)
const crossbarLength = computed(() => crossbar.value?.getTotalLength() ?? 0)

// Кончик пера следует за теми же контурами, по которым проявляются чернила.
const quillTransform = computed(() => {
  if (!letter.value || !crossbar.value) return itemTransform.value
  const first = letter.value.getPointAtLength(letterLength.value * mainStroke.value)
  const second = crossbar.value.getPointAtLength(crossbarLength.value * crossStroke.value)
  const lift = strokeProgress(QUILL.mainEnd, QUILL.crossStart)
  const finishLift = strokeProgress(QUILL.crossEnd, 1)
  const x = first.x + (second.x - first.x) * lift
  const y = first.y + (second.y - first.y) * lift - QUILL.lift * (Math.sin(lift * Math.PI) + finishLift / 2)
  const scale = 1 + (QUILL.scale - 1) * zoom.value
  return `${itemTransform.value} translate(${x * zoom.value} ${y * zoom.value}) rotate(${QUILL.tilt * zoom.value}) scale(${scale})`
})

const cubeAngle = ref(0)
const detailOpacity = computed(() => {
  const name = active.value?.name
  if (name !== 'cube' && name !== 'earth' && name !== 'flask') return 0
  return Math.max(0, (zoom.value - DETAIL_START) / (1 - DETAIL_START))
})

// Проекции вершин двух горизонтальных граней при повороте вокруг вертикали.
const cube = computed(() => {
  const sin = Math.sin(cubeAngle.value)
  const cos = Math.cos(cubeAngle.value)
  const x = CUBE_RADIUS_X * cos
  const z = CUBE_RADIUS_X * sin
  const y = CUBE_RADIUS_Y * sin
  const depth = CUBE_RADIUS_Y * cos
  const h = CUBE_RADIUS_Y
  const left = `${-x} ${-h + y}`
  const right = `${x} ${-h - y}`
  const near = `${z} ${-h + depth}`
  const far = `${-z} ${-h - depth}`
  const bottom = `${z} ${h + depth}`
  return {
    front: `M${left} L${far} L${right} L${near} Z M${left} v${2 * h} L${bottom} L${x} ${h - y} V${-h - y} M${near} L${bottom}`,
    back: `M${far} v${2 * h} M${-x} ${h + y} L${-z} ${h - depth} L${x} ${h - y}`,
  }
})

const lensTransform = computed(() => {
  const scale = LENS.idleScale + (LENS.zoomScale - LENS.idleScale) * zoom.value
  return `translate(${LENS.x * zoom.value} ${LENS.y * zoom.value}) scale(${scale})`
})

let index = 0
let elapsed = 0
let flightPhase: 'idle' | 'in' | 'inspect' | 'out' = 'idle'
let flightHome: DOMMatrix | null = null
let reducedTimer: ReturnType<typeof setTimeout> | undefined
let stopSound: (() => void) | undefined

function ease(progress: number) {
  return (1 - Math.cos(Math.PI * progress)) / 2
}

// Предмет и лупа находятся в разных группах SVG: матрицу кэшируем на старте подлёта и возврата,
// чтобы не дёргать синхронный getCTM() на каждом кадре RAF.
function captureFlightHome() {
  const source = objects.value?.children[index]?.firstElementChild
  const to = lens.value?.getCTM()
  const from = source instanceof SVGGraphicsElement && source.getCTM()
  if (!from || !to) return null
  return to.inverse().multiply(from)
}

function flightTransform(progress: number, scale: number) {
  if (!flightHome) return ''
  const rest = 1 - progress
  const x = flightHome.e * rest + LENS.x * progress
  const y = flightHome.f * rest + LENS.y * progress
  const size = scale * progress
  return `matrix(${flightHome.a * rest + size} ${flightHome.b * rest} ${flightHome.c * rest} ${flightHome.d * rest + size} ${x} ${y})`
}

function inspectTransform(item: typeof ITEMS[number], progress: number) {
  const center = `translate(${LENS.x} ${LENS.y}) scale(${item.scale})`
  if (item.name === 'atom') return `${center} rotate(${FULL_TURN * ease(progress)})`
  return center
}

function inspectionDuration(item: typeof ITEMS[number]) {
  if (item.name === 'quill') return WRITE_MS
  if (item.name === 'earth' || item.name === 'flask') return GREETING_MS
  return INSPECT_MS
}

function finish() {
  stopSound?.()
  stopSound = undefined
  index = (index + 1) % ITEMS.length
  active.value = undefined
  elapsed = 0
  flightPhase = 'idle'
  flightHome = null
  writing.value = 0
  zoom.value = 0
  cubeAngle.value = 0
}

const loop = useFrameLoop((dt) => {
  if (loop.isReducedMotion()) return
  elapsed += dt * 1000
  const item = active.value
  if (!item) {
    if (elapsed >= AUTO_PAUSE_MS) inspectNext('auto')
    return
  }
  const duration = inspectionDuration(item)
  const total = FLIGHT_MS * 2 + duration
  if (elapsed >= total) return finish()

  const edge = Math.min(elapsed, total - elapsed)
  if (item.name === 'quill') writing.value = Math.min(1, Math.max(0, (elapsed - FLIGHT_MS) / duration))
  zoom.value = ease(Math.min(1, edge / FLIGHT_MS))
  if (edge < FLIGHT_MS) {
    if (elapsed > FLIGHT_MS && flightPhase !== 'out') {
      flightPhase = 'out'
      flightHome = captureFlightHome()
    }
    cubeAngle.value = 0
    itemTransform.value = flightTransform(zoom.value, item.scale)
    return
  }
  flightPhase = 'inspect'
  const progress = (elapsed - FLIGHT_MS) / duration
  if (item.name === 'cube') cubeAngle.value = CUBE_TURN * Math.sin(ease(progress) * Math.PI * 2)
  itemTransform.value = inspectTransform(item, progress)
}, {
  onPause: () => {
    stopSound?.()
    stopSound = undefined
  },
})

function inspectNext(trigger: 'manual' | 'auto') {
  if (isTabHidden.value) return
  if (active.value) {
    clearTimeout(reducedTimer)
    finish()
  }
  const item = ITEMS[index]!
  active.value = item
  elapsed = 0
  if (loop.isReducedMotion()) {
    zoom.value = 1
    if (item.name === 'quill') writing.value = 1
    itemTransform.value = inspectTransform(item, 0)
    reducedTimer = setTimeout(finish, inspectionDuration(item))
    return
  }
  flightPhase = 'in'
  flightHome = captureFlightHome()
  itemTransform.value = flightTransform(0, item.scale)
  if (trigger === 'manual') stopSound = playExplorerSound(item.name, FLIGHT_MS / 1000)
}

function syncTabVisibility() {
  isTabHidden.value = document.hidden
}

onMounted(() => {
  syncTabVisibility()
  document.addEventListener('visibilitychange', syncTabVisibility)
})

onUnmounted(() => {
  stopSound?.()
  clearTimeout(reducedTimer)
  document.removeEventListener('visibilitychange', syncTabVisibility)
})
</script>

<style scoped lang="scss">
.nat-explorer {
  --nat-glass-blue: rgb(var(--rgb-cool-light) / 1);

  &--tab-hidden :deep(*) {
    animation-play-state: paused !important;
  }

  :deep(.nat-figure__eye:first-child) {
    x: 242px;
  }

  :deep(.nat-figure__eye:last-child) {
    x: 336px;
    y: 241px;
    width: 23px;
    height: 65px;
    rx: 11px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .nat-explorer__float {
    animation: explorer-float 2.5s ease-in-out infinite alternate;
  }

  .nat-explorer__atom {
    animation: explorer-spin 30s linear infinite;
  }

  .nat-explorer__land {
    animation: explorer-turn 6s ease-in-out infinite alternate;
  }

  .nat-explorer__glint {
    animation: explorer-glint 4s ease-in-out infinite;
  }

  .nat-explorer__spark {
    transform-box: fill-box;
    transform-origin: center;
    animation: explorer-shine 1.7s ease-in-out infinite alternate;

    &--two { animation-delay: -1.6s; }
    &--three { animation-delay: -3.8s; }
  }

  .nat-explorer__fluid {
    animation: explorer-wave 3s ease-in-out infinite alternate;
  }

  .nat-explorer__bubble {
    animation: explorer-rise 2.2s ease-out infinite;
  }

  .nat-explorer__vapor {
    animation: explorer-pop 2.7s ease-out infinite;
  }

  .nat-explorer__wave-claw {
    transform-origin: 20px 1px;
    animation: explorer-greeting 0.25s ease-in-out 0.16s 6 alternate;
  }

  .nat-explorer__waves {
    animation: explorer-waves 0.9s ease-in-out infinite alternate;
  }

  .nat-explorer__molecule {
    animation: explorer-wiggle 0.48s ease-in-out infinite alternate;
  }

  .nat-explorer__molecule-eyes {
    transform-box: fill-box;
    transform-origin: center;
    animation: explorer-blink 1.1s ease-in-out infinite;
  }
}

@keyframes explorer-float {
  from { transform: translateY(9px) rotate(-5deg); }
  to { transform: translateY(-10px) rotate(6deg); }
}

@keyframes explorer-spin {
  to { transform: rotate(360deg); }
}

@keyframes explorer-turn {
  from { transform: translateX(-6px); }
  to { transform: translateX(6px); }
}

@keyframes explorer-greeting {
  to { transform: rotate(-42deg); }
}

@keyframes explorer-waves {
  from { transform: translateX(-7px); }
  to { transform: translateX(7px); }
}

@keyframes explorer-wiggle {
  from { transform: rotate(-12deg) translateY(3px); }
  to { transform: rotate(12deg) translateY(-4px); }
}

@keyframes explorer-blink {
  0%, 40%, 56%, 100% { transform: scaleY(1); }
  48% { transform: scaleY(0.06); }
}

@keyframes explorer-glint {
  0%, 55% { transform: translateX(-158px); }
  95%, 100% { transform: translateX(165px); }
}

@keyframes explorer-shine {
  from { transform: scale(0.55); opacity: 0.5; }
  to { transform: scale(1.1); opacity: 1; }
}

@keyframes explorer-wave {
  from { transform: translateY(-2px) scaleY(1.04); }
  to { transform: translateY(2px) scaleY(0.97); }
}

@keyframes explorer-rise {
  0% { transform: translate(1px, 26px); opacity: 0; }
  18% { opacity: 0.85; }
  49% { transform: translate(-3px, 1px); }
  82% { opacity: 0.96; }
  100% { transform: translate(2px, -24px); opacity: 0; }
}

@keyframes explorer-pop {
  0% { transform: translateY(14px) scale(0.5); opacity: 0; }
  22% { opacity: 1; }
  66% { transform: translate(-2px, -15px) scale(1.05); opacity: 0.95; }
  100% { transform: translate(2px, -39px) scale(0.8); opacity: 0; }
}
</style>
