<template>
  <div class="activity-qr">
    <div class="activity-qr__frame">
      <svg
        class="activity-qr__svg"
        :viewBox="`0 0 ${qr.size} ${qr.size}`"
        role="img"
        :aria-label="t('shareDialog.qrAlt', { title })"
        shape-rendering="crispEdges"
      >
        <rect :width="qr.size" :height="qr.size" fill="#ffffff" />
        <path :d="qr.path" fill="#1a2140" />
      </svg>
    </div>

    <slot name="hint" />

    <button class="activity-qr__download" type="button" @click="downloadPng">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" />
      </svg>
      <span>{{ t('shareDialog.downloadQr') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { downloadActivityQrPng, encodeActivityQr } from '../downloadQr'

const props = defineProps<{
  url: string
  title: string
  joinCode?: string | null
}>()

const { t } = useI18n()

const qr = computed(() => encodeActivityQr(props.url))

function downloadPng() {
  downloadActivityQrPng(props.url, props.joinCode)
}
</script>

<style scoped lang="scss">
.activity-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.activity-qr__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 140px;
  height: 140px;
  padding: 8px;
  border: 1px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: var(--radius-m);
  background: var(--color-white);
}

.activity-qr__svg {
  display: block;
  width: 100%;
  height: 100%;
}

.activity-qr__download {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 38px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease;

  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.18);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .activity-qr__download {
    transition: none;
  }
}
</style>
