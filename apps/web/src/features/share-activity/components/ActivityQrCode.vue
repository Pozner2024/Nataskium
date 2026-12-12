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
import { encode } from 'uqr'
import { computed } from 'vue'
import { useI18n } from '#imports'

const QR_BORDER_MODULES = 2
const PNG_TARGET_SIZE = 512
const QR_DARK_COLOR = '#1a2140'
const QR_LIGHT_COLOR = '#ffffff'

const props = defineProps<{
  url: string
  title: string
  joinCode?: string | null
}>()

const { t } = useI18n()

const qr = computed(() => {
  const { data, size } = encode(props.url, { ecc: 'M', border: QR_BORDER_MODULES })
  const commands: string[] = []
  for (let y = 0; y < size; y++) {
    const row = data[y]
    if (!row) continue
    for (let x = 0; x < size; x++) {
      if (row[x]) commands.push(`M${x} ${y}h1v1h-1z`)
    }
  }
  return { data, size, path: commands.join('') }
})

function downloadPng() {
  const { data, size } = qr.value
  const scale = Math.max(1, Math.floor(PNG_TARGET_SIZE / size))
  const canvasSize = size * scale
  const canvas = document.createElement('canvas')
  canvas.width = canvasSize
  canvas.height = canvasSize
  const context = canvas.getContext('2d')
  if (!context) return

  context.fillStyle = QR_LIGHT_COLOR
  context.fillRect(0, 0, canvasSize, canvasSize)
  context.fillStyle = QR_DARK_COLOR
  for (let y = 0; y < size; y++) {
    const row = data[y]
    if (!row) continue
    for (let x = 0; x < size; x++) {
      if (row[x]) context.fillRect(x * scale, y * scale, scale, scale)
    }
  }

  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download = props.joinCode ? `nataskium-${props.joinCode}-qr.png` : 'nataskium-qr.png'
  link.click()
}
</script>

<style scoped lang="scss">
.activity-qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.activity-qr__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 204px;
  height: 204px;
  padding: 10px;
  border: 1px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: 18px;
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
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 14px;
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: 15px;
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
