<template>
  <AppDialog
    v-model:open="isOpen"
    class="share-dialog"
    :class="{ 'share-dialog--with-code': Boolean(joinCode) }"
    :title="t('shareDialog.title')"
    :close-label="t('shareDialog.close')"
  >
    <p v-if="title" class="share-dialog__activity">{{ t('shareDialog.activityTitle', { title }) }}</p>

    <div class="share-dialog__grid" :class="{ 'share-dialog__grid--two': Boolean(joinCode) }">
      <div v-if="joinCode" class="share-dialog__section share-dialog__section--code">
        <span class="share-dialog__section-label">{{ t('shareDialog.codeLabel') }}</span>
        <p class="share-dialog__code">{{ joinCode }}</p>
        <p class="share-dialog__section-hint">{{ t('shareDialog.codeHint') }}</p>
        <button
          class="share-dialog__action"
          :class="actionModifier('code')"
          type="button"
          @click="copyText('code', joinCode)"
        >
          {{ codeButtonLabel }}
        </button>
      </div>

      <div v-if="shareUrl" class="share-dialog__section share-dialog__section--qr">
        <span class="share-dialog__section-label">{{ t('shareDialog.qrLabel') }}</span>
        <ActivityQrCode class="share-dialog__qr" :url="shareUrl" :title="title" :join-code="joinCode">
          <template #hint>
            <p class="share-dialog__section-hint">{{ t('shareDialog.qrHint') }}</p>
          </template>
        </ActivityQrCode>
      </div>
    </div>

    <div class="share-dialog__section share-dialog__section--link">
      <span class="share-dialog__section-label">{{ t('shareDialog.linkLabel') }}</span>
      <div class="share-dialog__link-row">
        <input
          class="share-dialog__link-input"
          type="text"
          readonly
          :value="shareUrl"
          :aria-label="t('shareDialog.linkLabel')"
          @focus="selectLink"
          @click="selectLink"
        >
        <button
          class="share-dialog__action share-dialog__action--inline"
          :class="actionModifier('link')"
          type="button"
          @click="copyText('link', shareUrl)"
        >
          {{ linkButtonLabel }}
        </button>
      </div>
      <p class="share-dialog__section-hint">{{ t('shareDialog.linkHint') }}</p>
    </div>

    <p class="share-dialog__live" role="status">{{ announcement }}</p>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { AppDialog } from '@/shared'
import ActivityQrCode from './components/ActivityQrCode.vue'

type CopyTarget = 'code' | 'link'
type CopyStatus = 'copied' | 'failed'

const COPY_STATUS_MS = 2500

defineProps<{
  title: string
  shareUrl: string
  joinCode?: string | null
}>()

const isOpen = defineModel<boolean>('open', { default: false })

const { t } = useI18n()

const copyState = ref<{ target: CopyTarget; status: CopyStatus } | null>(null)
const announcement = ref('')
let resetTimer: ReturnType<typeof setTimeout> | undefined

const codeButtonLabel = computed(() => {
  if (copyState.value?.target !== 'code') return t('shareDialog.copyCode')
  return copyState.value.status === 'copied' ? t('shareDialog.codeCopied') : t('shareDialog.copyFailed')
})

const linkButtonLabel = computed(() => {
  if (copyState.value?.target !== 'link') return t('shareDialog.copyLink')
  return copyState.value.status === 'copied' ? t('shareDialog.linkCopied') : t('shareDialog.copyFailed')
})

function actionModifier(target: CopyTarget): string | undefined {
  if (copyState.value?.target !== target) return undefined
  return `share-dialog__action--${copyState.value.status}`
}

function selectLink(event: Event) {
  const input = event.target as HTMLInputElement | null
  input?.select()
}

async function copyText(target: CopyTarget, value: string) {
  let status: CopyStatus = 'copied'
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    status = 'failed'
  }
  copyState.value = { target, status }
  if (status === 'failed') {
    announcement.value = t('shareDialog.copyFailed')
  } else {
    announcement.value = target === 'code' ? t('shareDialog.codeCopied') : t('shareDialog.linkCopied')
  }
  clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    copyState.value = null
    announcement.value = ''
  }, COPY_STATUS_MS)
}

watch(isOpen, (open) => {
  if (!open) {
    clearTimeout(resetTimer)
    copyState.value = null
    announcement.value = ''
  }
})

onBeforeUnmount(() => clearTimeout(resetTimer))
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.share-dialog--with-code {
  @include tablet {
    --dialog-width: 560px;
  }
}

.share-dialog__activity {
  margin: -6px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.share-dialog__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.share-dialog__grid--two {
  @include tablet {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.share-dialog__section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px;
  border: 1px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.06);
  text-align: center;
}

.share-dialog__section--code {
  justify-content: space-between;
}

.share-dialog__section-label {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
}

.share-dialog__code {
  margin: auto 0;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-4xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.12em;
  line-height: 1.15;
}

.share-dialog__section-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  line-height: 1.3;
}

.share-dialog__qr {
  width: 100%;
}

.share-dialog__link-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;

  @include tablet {
    flex-direction: row;
    align-items: center;
  }
}

.share-dialog__link-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  height: 38px;
  padding: 0 10px;
  border: 1px solid rgb(var(--rgb-blue) / 0.22);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text-muted);
  font-family: var(--font-body);
  font-size: var(--text-s);
  line-height: 1.2;
  text-overflow: ellipsis;

  &:focus {
    outline: none;
    border-color: var(--color-blue);
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }
}

.share-dialog__action {
  display: flex;
  align-items: center;
  justify-content: center;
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
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.18);
    }
  }
}

.share-dialog__action--inline {
  @include tablet {
    flex: none;
    width: auto;
  }
}

.share-dialog__action--copied {
  background: rgb(var(--rgb-green) / 0.18);
  color: var(--color-text);
}

.share-dialog__action--failed {
  background: rgb(var(--rgb-orange) / 0.18);
  color: var(--color-text);
}

.share-dialog__live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

@media (prefers-reduced-motion: reduce) {
  .share-dialog__action {
    transition: none;
  }
}
</style>
