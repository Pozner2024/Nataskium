<template>
  <div v-if="!isHidden" class="nat-assistant" :class="{ 'nat-assistant--open': isOpen }">
    <div class="nat-assistant__launcher-wrap">
      <button
        ref="launcherBtn"
        type="button"
        class="nat-assistant__launcher"
        :class="{ 'nat-assistant__launcher--highlighted': isLauncherHighlighted }"
        :aria-label="t('natAssistant.launcherAria')"
        :aria-expanded="isOpen"
        aria-haspopup="dialog"
        @click="open"
      >
        <NatBadgeIcon :size="36" :paused="isOpen" />
        <span class="nat-assistant__launcher-label">{{ t('natAssistant.launcherLabel') }}</span>
      </button>
    </div>

    <div
      ref="overlayEl"
      class="nat-assistant__overlay"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      :inert="!isOpen"
      @click="onOverlayClick"
    >
      <div class="nat-assistant__top" @click.stop>
        <button
          type="button"
          class="nat-assistant__reset"
          :class="{ 'nat-assistant__reset--visible': messages.length > 0 }"
          :tabindex="messages.length > 0 ? 0 : -1"
          @click="resetDialog"
        >
          {{ t('natAssistant.resetButton') }}
        </button>
        <button
          ref="closeBtn"
          type="button"
          class="nat-assistant__close"
          :aria-label="t('natAssistant.closeAria')"
          @click="close"
        >
          <svg class="nat-assistant__close-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div class="nat-assistant__hero" @click.stop>
        <div class="nat-assistant__nat">
          <div class="nat-assistant__nat-float">
            <NatBadgeIcon ref="heroNat" :size="56" :paused="!isOpen" />
          </div>
        </div>
        <div class="nat-assistant__greeting">
          <h2 :id="titleId" class="nat-assistant__title">{{ t('natAssistant.greetingTitle') }}</h2>
          <p class="nat-assistant__sub">{{ greetingSub }}</p>
        </div>
      </div>

      <div
        v-if="messages.length > 0 || isTyping"
        ref="feedEl"
        class="nat-assistant__feed"
        aria-live="polite"
        @click.stop
      >
        <div
          v-for="msg in messages"
          :key="msg.id"
          class="nat-assistant__msg"
          :class="msg.sender === 'user' ? 'nat-assistant__msg--user' : 'nat-assistant__msg--bot'"
        >
          <strong v-if="msg.title" class="nat-assistant__msg-title">{{ msg.title }}</strong>
          <p class="nat-assistant__msg-text">{{ msg.text }}</p>
        </div>

        <div
          v-if="isTyping"
          class="nat-assistant__msg nat-assistant__msg--bot"
          :aria-label="t('natAssistant.typingAria')"
        >
          <span class="nat-assistant__typing" aria-hidden="true">
            <span class="nat-assistant__dot" />
            <span class="nat-assistant__dot" />
            <span class="nat-assistant__dot" />
          </span>
        </div>
      </div>

      <div class="nat-assistant__chips" @click.stop>
        <button
          v-for="(article, index) in contextArticles"
          :key="article.id"
          type="button"
          class="nat-assistant__chip"
          :style="{ '--chip-index': index }"
          @click="pickArticle(article.id)"
        >
          {{ article.chip }}
        </button>
      </div>

      <form class="nat-assistant__composer" @click.stop @submit.prevent="submitQuestion">
        <input
          v-model="inputText"
          type="text"
          class="nat-assistant__input"
          :maxlength="ASSISTANT_QUESTION_MAX_LENGTH"
          :placeholder="t('natAssistant.inputPlaceholder')"
          autocomplete="off"
        >
        <button
          type="submit"
          class="nat-assistant__send"
          :disabled="isTyping"
          :aria-label="t('natAssistant.sendAria')"
        >
          ↑
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ASSISTANT_QUESTION_MAX_LENGTH } from '@nataskium/shared/schemas'
import { nextTick, onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from '#imports'
import { NatBadgeIcon } from '@/shared'
import { useNatAssistant } from './useNatAssistant'

const FOCUSABLE_SELECTOR = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled])'
const PANEL_MODE_QUERY = '(min-width: 768px)'

const { t } = useI18n()
const titleId = useId()

const launcherBtn = useTemplateRef<HTMLButtonElement>('launcherBtn')
const closeBtn = useTemplateRef<HTMLButtonElement>('closeBtn')
const overlayEl = useTemplateRef<HTMLElement>('overlayEl')
const feedEl = useTemplateRef<HTMLElement>('feedEl')
const heroNat = useTemplateRef<InstanceType<typeof NatBadgeIcon>>('heroNat')

const {
  isHidden,
  isOpen,
  isLauncherHighlighted,
  isTyping,
  inputText,
  messages,
  contextArticles,
  greetingSub,
  open,
  close,
  resetDialog,
  pickArticle,
  submitQuestion,
} = useNatAssistant({
  onHappy: (durationMs) => heroNat.value?.triggerHappy(durationMs),
})

function onOverlayClick(event: MouseEvent) {
  if (event.target === overlayEl.value) close()
}

function lockPageScroll(isLocked: boolean) {
  if (isLocked && window.matchMedia(PANEL_MODE_QUERY).matches) return
  document.documentElement.style.overflow = isLocked ? 'hidden' : ''
}

function trapFocus(event: KeyboardEvent) {
  const container = overlayEl.value
  if (!container) return
  const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  if (focusable.length === 0) return

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
    return
  }
  if (event.key === 'Tab') {
    trapFocus(event)
  }
}

async function scrollFeedToBottom() {
  await nextTick()
  if (feedEl.value) {
    feedEl.value.scrollTop = feedEl.value.scrollHeight
  }
}

watch(
  () => [messages.value.length, isTyping.value],
  () => {
    void scrollFeedToBottom()
  },
)

watch(isOpen, async (opened) => {
  lockPageScroll(opened)
  if (opened) {
    document.addEventListener('keydown', onKeydown)
    await nextTick()
    closeBtn.value?.focus({ preventScroll: true })
  } else {
    document.removeEventListener('keydown', onKeydown)
    await nextTick()
    launcherBtn.value?.focus({ preventScroll: true })
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  if (isOpen.value) lockPageScroll(false)
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.nat-assistant__launcher-wrap {
  position: fixed;
  right: 16px;
  bottom: 0;
  z-index: var(--z-nat-assistant-launcher);
  transition: transform 0.24s ease, opacity 0.2s ease;

  @include tablet {
    right: 24px;
  }

  @include desktop {
    right: 32px;
  }
}

.nat-assistant--open .nat-assistant__launcher-wrap {
  opacity: 0;
  transform: translateY(24px);
  pointer-events: none;
}

.nat-assistant__launcher {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px 15px calc(9px + env(safe-area-inset-bottom, 0px));
  background: var(--color-text);
  border: 1.5px solid rgb(var(--rgb-blue-light) / 0.35);
  border-bottom: none;
  border-radius: 26px 26px 0 0;
  cursor: pointer;
  box-shadow: 0 -6px 22px rgb(var(--rgb-footer-night) / 0.28);
  transform: translateY(7px);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.nat-assistant__launcher--highlighted {
  border-color: var(--color-blue-light);
  transform: translateY(0);
  box-shadow: 0 -8px 26px rgb(var(--rgb-footer-night) / 0.36);
}

@media (hover: hover) {
  .nat-assistant__launcher:hover {
    transform: translateY(0);
    box-shadow: 0 -8px 26px rgb(var(--rgb-footer-night) / 0.36);
  }
}

.nat-assistant__launcher-label {
  margin-top: 3px;
  color: var(--color-blue-light);
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
}

.nat-assistant__overlay {
  --focus-color: var(--color-blue-light);

  position: fixed;
  inset: 0;
  z-index: var(--z-nat-assistant-overlay);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 10px;
  padding: calc(14px + env(safe-area-inset-top, 0px)) 14px calc(16px + env(safe-area-inset-bottom, 0px));
  background: rgb(var(--rgb-footer-night) / 0.46);
  backdrop-filter: blur(7px);
  opacity: 0;
  clip-path: circle(0% at 88% 95%);
  pointer-events: none;
  transition:
    clip-path 0.34s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.24s ease 0.08s;

  @include tablet {
    inset: auto 24px 20px auto;
    width: 400px;
    max-height: min(640px, calc(100dvh - 40px));
    padding: 16px;
    border: 1px solid rgb(var(--rgb-blue-light) / 0.3);
    border-radius: 28px;
    box-shadow: 0 20px 56px rgb(var(--rgb-footer-night) / 0.36);
    clip-path: circle(0% at 92% 96%);
  }

  @include desktop {
    right: 32px;
    bottom: 24px;
    width: 420px;
    padding: 18px;
  }
}

.nat-assistant--open .nat-assistant__overlay {
  opacity: 1;
  clip-path: circle(150% at 88% 95%);
  pointer-events: auto;
  transition:
    clip-path 0.5s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.28s ease;

  @include tablet {
    clip-path: circle(150% at 92% 96%);
  }
}

.nat-assistant__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: auto;
  opacity: 0;
  transform: translateY(-18px) scale(0.8);
  transition: opacity 0.16s ease, transform 0.18s ease;

  @include tablet {
    margin-bottom: 4px;
  }
}

.nat-assistant--open .nat-assistant__top {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    opacity 0.28s ease 0.24s,
    transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) 0.24s;
}

.nat-assistant__reset {
  padding: 6px 12px;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.3);
  border-radius: 999px;
  background: rgb(var(--rgb-footer-night) / 0.88);
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s ease;
}

.nat-assistant__reset--visible {
  opacity: 1;
  pointer-events: auto;
}

.nat-assistant__close {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin-left: auto;
  padding: 0;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.3);
  border-radius: 50%;
  background: rgb(var(--rgb-footer-night) / 0.88);
  color: var(--color-white);
  cursor: pointer;
}

.nat-assistant__close-icon {
  display: block;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
}

.nat-assistant__hero {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.nat-assistant__nat {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  filter: drop-shadow(0 8px 16px rgb(var(--rgb-footer-night) / 0.42));
  opacity: 0;
  transform: translate(110px, 110px) scale(0.35) rotate(-18deg);
  transition: opacity 0.2s ease, transform 0.26s cubic-bezier(0.4, 0, 0.2, 1);
}

.nat-assistant--open .nat-assistant__nat {
  opacity: 1;
  transform: translate(0, 0) scale(1) rotate(0deg);
  transition:
    opacity 0.26s ease 0.08s,
    transform 0.58s cubic-bezier(0.34, 1.56, 0.64, 1) 0.08s;
}

.nat-assistant__nat-float {
  animation: nat-assistant-float 3.2s ease-in-out infinite;
}

.nat-assistant__greeting {
  padding: 12px 15px;
  background: var(--color-night);
  border: 1px solid rgb(var(--rgb-blue-light) / 0.28);
  border-radius: 20px 20px 20px 6px;
  color: var(--color-white);
  box-shadow: 0 14px 32px rgb(var(--rgb-footer-night) / 0.38);
  transform-origin: left bottom;
  opacity: 0;
  transform: translate(-18px, 26px) scale(0.55);
  transition: opacity 0.16s ease, transform 0.2s ease;
}

.nat-assistant--open .nat-assistant__greeting {
  opacity: 1;
  transform: translate(0, 0) scale(1);
  transition:
    opacity 0.28s ease 0.2s,
    transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) 0.2s;
}

.nat-assistant__title {
  margin: 0 0 3px;
  font-family: var(--font-display);
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.3;
}

.nat-assistant__sub {
  margin: 0;
  color: var(--color-night-text);
  font-size: 12.5px;
  line-height: 1.4;
}

.nat-assistant__feed {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  max-height: 40vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;

  @include tablet {
    max-height: 300px;
  }

  @include desktop {
    max-height: 340px;
  }
}

.nat-assistant__feed::-webkit-scrollbar {
  display: none;
}

.nat-assistant__msg {
  max-width: 90%;
  padding: 11px 14px;
  border-radius: 18px;
  font-size: 12.5px;
  line-height: 1.45;
  box-shadow: 0 10px 24px rgb(var(--rgb-footer-night) / 0.32);
}

.nat-assistant__msg--user {
  align-self: flex-end;
  background: var(--color-blue);
  color: var(--color-white);
  border-bottom-right-radius: 5px;
  transform-origin: right bottom;
  animation: nat-assistant-bubble 0.36s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.nat-assistant__msg--bot {
  align-self: flex-start;
  background: var(--color-night);
  border: 1px solid rgb(var(--rgb-blue-light) / 0.28);
  color: var(--color-white);
  border-bottom-left-radius: 5px;
  transform-origin: left bottom;
  animation: nat-assistant-bubble 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.nat-assistant__msg-title {
  display: block;
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 700;
}

.nat-assistant__msg-text {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.nat-assistant__typing {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 2px;
}

.nat-assistant__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-blue-light);
  animation: nat-assistant-dot 0.85s ease-in-out infinite;
}

.nat-assistant__dot:nth-child(2) {
  animation-delay: 0.15s;
}

.nat-assistant__dot:nth-child(3) {
  animation-delay: 0.3s;
}

.nat-assistant__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.nat-assistant__chip {
  padding: 7px 12px;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.36);
  border-radius: 999px;
  background: rgb(var(--rgb-footer-night) / 0.92);
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  opacity: 0;
  transform: translateY(34px) scale(0.75);
  transition: opacity 0.14s ease, transform 0.18s ease;
}

.nat-assistant--open .nat-assistant__chip {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    opacity 0.26s ease calc(0.28s + var(--chip-index, 0) * 0.085s),
    transform 0.46s cubic-bezier(0.34, 1.56, 0.64, 1) calc(0.28s + var(--chip-index, 0) * 0.085s);
}

@media (hover: hover) {
  .nat-assistant__chip:hover {
    border-color: var(--color-blue-light);
    background: var(--color-text);
    transform: translateY(-2px);
  }
}

.nat-assistant__composer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 6px 16px;
  background: var(--color-night);
  border: 1px solid rgb(var(--rgb-blue-light) / 0.34);
  border-radius: 999px;
  box-shadow: 0 12px 30px rgb(var(--rgb-footer-night) / 0.44);
  opacity: 0;
  transform: translateY(52px) scale(0.9);
  transition: opacity 0.15s ease, transform 0.2s ease;
}

.nat-assistant--open .nat-assistant__composer {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    opacity 0.28s ease 0.22s,
    transform 0.46s cubic-bezier(0.34, 1.4, 0.64, 1) 0.22s,
    border-color 0.15s ease;
}

.nat-assistant__composer:focus-within {
  border-color: var(--color-blue-light);
}

.nat-assistant__input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: 14px;
  outline: none;
}

.nat-assistant__input::placeholder {
  color: var(--color-night-text);
}

.nat-assistant__send {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: var(--color-blue);
  color: var(--color-white);
  font-size: 16px;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;
}

.nat-assistant__send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (hover: hover) {
  .nat-assistant__send:hover:not(:disabled) {
    background: var(--color-blue-dark);
  }
}

@keyframes nat-assistant-float {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }

  50% {
    transform: translateY(-6px) rotate(2deg);
  }
}

@keyframes nat-assistant-bubble {
  from {
    opacity: 0;
    transform: translateY(20px) scale(0.68);
  }

  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes nat-assistant-dot {
  0%,
  80%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }

  40% {
    opacity: 1;
    transform: translateY(-4px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nat-assistant__nat-float,
  .nat-assistant__dot,
  .nat-assistant__msg--user,
  .nat-assistant__msg--bot {
    animation: none;
  }

  .nat-assistant__launcher-wrap,
  .nat-assistant__launcher,
  .nat-assistant__overlay,
  .nat-assistant__top,
  .nat-assistant__nat,
  .nat-assistant__greeting,
  .nat-assistant__chip,
  .nat-assistant__composer {
    transition: none;
  }
}
</style>
