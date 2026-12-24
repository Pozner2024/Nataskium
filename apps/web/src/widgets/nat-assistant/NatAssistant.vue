<template>
  <div v-if="!isHidden" class="nat-assistant" :class="{ 'nat-assistant--open': isOpen, 'nat-assistant--compact': isLauncherCompact }">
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
        <NatBadgeIcon :size="LAUNCHER_NAT_SIZE" :paused="isOpen" />
        <span class="nat-assistant__launcher-label">{{ t('natAssistant.launcherLabel') }}</span>
      </button>
    </div>

    <div
      class="nat-assistant__backdrop"
      aria-hidden="true"
      @click="close"
    />

    <div
      ref="overlayEl"
      class="nat-assistant__overlay"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      :inert="!isOpen"
    >
      <div class="nat-assistant__grab" aria-hidden="true">
        <span class="nat-assistant__grab-bar" />
      </div>

      <div
        class="nat-assistant__header"
        :class="{ 'nat-assistant__header--compact': isCompactHeader }"
      >
        <div v-if="isCompactHeader" class="nat-assistant__brand">
          <NatBadgeIcon ref="heroNat" :size="NAT_SIZE_COMPACT" :paused="!isOpen" />
          <h2 :id="titleId" class="nat-assistant__brand-name">{{ t('natAssistant.name') }}</h2>
          <span class="nat-assistant__brand-tag">· {{ t('natAssistant.roleTag') }}</span>
        </div>

        <div v-else class="nat-assistant__hero">
          <div class="nat-assistant__nat">
            <div class="nat-assistant__nat-float">
              <NatBadgeIcon ref="heroNat" :size="NAT_SIZE_NORMAL" :paused="!isOpen" />
            </div>
          </div>
          <div class="nat-assistant__greeting">
            <h2 :id="titleId" class="nat-assistant__title">{{ t('natAssistant.greetingTitle') }}</h2>
            <p class="nat-assistant__sub">{{ greetingSub }}</p>
          </div>
        </div>

        <div class="nat-assistant__actions">
          <button
            v-if="isCompactHeader"
            type="button"
            class="nat-assistant__reset"
            @click="onReset"
          >
            {{ t('natAssistant.reset') }}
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
      </div>

      <div v-if="!hasConversation" class="nat-assistant__chips">
        <button
          v-for="(article, index) in starterArticles"
          :key="article.id"
          type="button"
          class="nat-assistant__chip"
          :style="{ '--chip-index': index }"
          @click="onPickArticle(article.id)"
        >
          <span class="nat-assistant__chip-text">{{ article.chip }}</span>
          <span class="nat-assistant__chip-arrow" aria-hidden="true">→</span>
        </button>
      </div>

      <template v-else>
        <div
          ref="feedEl"
          class="nat-assistant__feed"
          :class="{ 'nat-assistant__feed--fade': isCompactHeader }"
          aria-live="polite"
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

        <div class="nat-assistant__faq">
          <button
            type="button"
            class="nat-assistant__faq-toggle"
            :aria-expanded="isFaqOpen"
            :aria-controls="faqId"
            @click="isFaqOpen = !isFaqOpen"
          >
            <span>{{ isFaqOpen ? t('natAssistant.faqHide') : t('natAssistant.faqShow') }}</span>
            <span aria-hidden="true">{{ isFaqOpen ? '▴' : '▾' }}</span>
          </button>

          <div v-if="isFaqOpen" :id="faqId" class="nat-assistant__chips nat-assistant__chips--inline">
            <button
              v-for="article in remainingArticles"
              :key="article.id"
              type="button"
              class="nat-assistant__chip"
              @click="onPickArticle(article.id)"
            >
              <span class="nat-assistant__chip-text">{{ article.chip }}</span>
              <span class="nat-assistant__chip-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </template>

      <p :id="privacyNoticeId" class="nat-assistant__privacy">{{ t('natAssistant.privacyNotice') }}</p>

      <form class="nat-assistant__composer" @click="onComposerClick" @submit.prevent="onSubmit">
        <input
          ref="inputEl"
          v-model="inputText"
          type="text"
          class="nat-assistant__input"
          :maxlength="ASSISTANT_QUESTION_MAX_LENGTH"
          :placeholder="t('natAssistant.inputPlaceholder')"
          :aria-label="t('natAssistant.inputPlaceholder')"
          :aria-describedby="privacyNoticeId"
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n, useRoute } from '#imports'
import { NatBadgeIcon } from '@/shared'
import type { AssistantArticleId } from './types'
import { useNatAssistant } from './useNatAssistant'

const FOCUSABLE_SELECTOR = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled])'
const PANEL_MODE_QUERY = '(min-width: 768px)'
const COMPACT_HEADER_MESSAGE_COUNT = 3
const LAUNCHER_NAT_SIZE = 36
const SCROLL_STEP_PX = 24
const NAT_SIZE_NORMAL = 50
const NAT_SIZE_COMPACT = 28

const { t } = useI18n()
const route = useRoute()
const titleId = useId()
const faqId = useId()
const privacyNoticeId = useId()

const launcherBtn = useTemplateRef<HTMLButtonElement>('launcherBtn')
const closeBtn = useTemplateRef<HTMLButtonElement>('closeBtn')
const overlayEl = useTemplateRef<HTMLElement>('overlayEl')
const feedEl = useTemplateRef<HTMLElement>('feedEl')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const heroNat = useTemplateRef<InstanceType<typeof NatBadgeIcon>>('heroNat')

const isFaqOpen = ref(false)

const {
  isHidden,
  isOpen,
  isLauncherHighlighted,
  isTyping,
  inputText,
  messages,
  contextArticles,
  starterArticles,
  greetingSub,
  open,
  close,
  resetDialog,
  pickArticle,
  submitQuestion,
} = useNatAssistant({
  onHappy: (durationMs) => heroNat.value?.triggerHappy(durationMs),
})

const hasConversation = computed(() => messages.value.length > 0 || isTyping.value)
const isCompactHeader = computed(() => messages.value.length >= COMPACT_HEADER_MESSAGE_COUNT)

const remainingArticles = computed(() => {
  const asked = new Set(messages.value.filter((msg) => msg.sender === 'user').map((msg) => msg.text))
  const unasked = contextArticles.value.filter((article) => !asked.has(article.chip))
  return unasked.length > 0 ? unasked : contextArticles.value
})

async function onPickArticle(id: AssistantArticleId) {
  isFaqOpen.value = false
  pickArticle(id)
  await nextTick()
  inputEl.value?.focus({ preventScroll: true })
}

function onSubmit() {
  isFaqOpen.value = false
  void submitQuestion()
}

async function onReset() {
  isFaqOpen.value = false
  resetDialog()
  await nextTick()
  inputEl.value?.focus({ preventScroll: true })
}

function onComposerClick(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('button')) return
  inputEl.value?.focus()
}

const isLauncherCompact = ref(false)
let lastScrollY = 0

function onPageScroll() {
  const { scrollY } = window
  if (scrollY <= SCROLL_STEP_PX) {
    isLauncherCompact.value = false
    lastScrollY = scrollY
    return
  }
  if (Math.abs(scrollY - lastScrollY) < SCROLL_STEP_PX) return
  isLauncherCompact.value = scrollY > lastScrollY
  lastScrollY = scrollY
}

watch(
  () => route.fullPath,
  () => {
    isLauncherCompact.value = false
    lastScrollY = 0
  },
)

let isScrollLocked = false
let isUnmounted = false

function lockPageScroll(isLocked: boolean) {
  if (isLocked) {
    if (window.matchMedia(PANEL_MODE_QUERY).matches) return
    document.documentElement.style.overflow = 'hidden'
    isScrollLocked = true
    return
  }
  if (!isScrollLocked) return
  document.documentElement.style.overflow = ''
  isScrollLocked = false
}

function trapFocus(event: KeyboardEvent) {
  const container = overlayEl.value
  if (!container) return
  const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  if (focusable.length === 0) return

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return

  if (!container.contains(document.activeElement)) {
    event.preventDefault()
    ;(event.shiftKey ? last : first).focus()
    return
  }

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

async function activateOpenState() {
  lockPageScroll(true)
  document.addEventListener('keydown', onKeydown)
  await nextTick()
  if (!isUnmounted && isOpen.value) {
    closeBtn.value?.focus({ preventScroll: true })
  }
}

async function deactivateOpenState() {
  lockPageScroll(false)
  isFaqOpen.value = false
  document.removeEventListener('keydown', onKeydown)
  await nextTick()
  if (!isUnmounted && !isOpen.value) {
    launcherBtn.value?.focus({ preventScroll: true })
  }
}

watch(isOpen, (opened) => {
  void (opened ? activateOpenState() : deactivateOpenState())
})

onMounted(() => {
  window.addEventListener('scroll', onPageScroll, { passive: true })
  if (isOpen.value) {
    void activateOpenState()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onPageScroll)
  isUnmounted = true
  document.removeEventListener('keydown', onKeydown)
  lockPageScroll(false)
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

.nat-assistant--compact .nat-assistant__launcher-wrap {
  transform: translateY(14px) scale(0.72);
  transform-origin: 100% 100%;

  @include tablet {
    transform: none;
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
  border-radius: var(--radius-xl) var(--radius-xl) 0 0;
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
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.2;
}

.nat-assistant__backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-nat-assistant-overlay);
  background: rgb(var(--rgb-footer-night) / 0.14);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.24s ease;

  @include tablet {
    display: none;
  }
}

.nat-assistant--open .nat-assistant__backdrop {
  opacity: 1;
  pointer-events: auto;
}

.nat-assistant__overlay {
  --focus-color: var(--color-blue-light);

  position: fixed;
  inset: auto 0 0;
  z-index: var(--z-nat-assistant-overlay);
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: auto;
  max-height: 88vh;
  max-height: 88dvh;
  padding: 10px 14px calc(16px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgb(var(--rgb-blue-light) / 0.32);
  border-radius: var(--radius-xl) var(--radius-xl) 0 0;
  background: rgb(var(--rgb-footer-night) / 0.46);
  backdrop-filter: blur(7px);
  box-shadow: 0 -14px 40px rgb(var(--rgb-footer-night) / 0.28);
  opacity: 0;
  clip-path: circle(0% at 88% 95%);
  pointer-events: none;
  transition:
    clip-path 0.34s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.24s ease 0.08s;

  @include tablet {
    inset: auto 24px 20px auto;
    width: 400px;
    max-height: calc(100vh - var(--header-height) - 36px);
    max-height: calc(100dvh - var(--header-height) - 36px);
    padding: 16px;
    border: 1px solid rgb(var(--rgb-blue-light) / 0.3);
    border-radius: var(--radius-xl);
    box-shadow: 0 20px 56px rgb(var(--rgb-footer-night) / 0.36);
    clip-path: circle(0% at 92% 96%);
  }

  @include desktop {
    right: 32px;
    bottom: 24px;
    width: 420px;
    max-height: calc(100vh - var(--header-height) - 44px);
    max-height: calc(100dvh - var(--header-height) - 44px);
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

.nat-assistant__grab {
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  padding-bottom: 2px;

  @include tablet {
    display: none;
  }
}

.nat-assistant__grab-bar {
  width: 38px;
  height: 4px;
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-footer-night) / 0.55);
}

.nat-assistant__header {
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.nat-assistant__header--compact {
  align-items: center;
}

.nat-assistant__brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 5px 14px 5px 8px;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.28);
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-footer-night) / 0.9);
  color: var(--color-white);
  box-shadow: 0 8px 20px rgb(var(--rgb-footer-night) / 0.28);
}

.nat-assistant__brand-name {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
}

.nat-assistant__brand-tag {
  overflow: hidden;
  color: var(--color-night-text);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nat-assistant__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
}

.nat-assistant__reset {
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.32);
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-footer-night) / 0.88);
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 8px 20px rgb(var(--rgb-footer-night) / 0.28);
  transition: background 0.15s ease, border-color 0.15s ease;
}

@media (hover: hover) {
  .nat-assistant__reset:hover {
    background: var(--color-night);
    border-color: var(--color-blue-light);
  }
}

.nat-assistant__close {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.32);
  border-radius: 50%;
  background: rgb(var(--rgb-footer-night) / 0.9);
  color: var(--color-white);
  cursor: pointer;
  box-shadow: 0 8px 20px rgb(var(--rgb-footer-night) / 0.32);
  opacity: 0;
  transform: translateY(-18px) scale(0.8);
  transition: opacity 0.16s ease, transform 0.18s ease, background 0.15s ease, border-color 0.15s ease;
}

.nat-assistant--open .nat-assistant__close {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    opacity 0.28s ease 0.24s,
    transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) 0.24s,
    background 0.15s ease,
    border-color 0.15s ease;
}

@media (hover: hover) {
  .nat-assistant__close:hover {
    background: var(--color-night);
    border-color: var(--color-blue-light);
  }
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
  flex: 1;
  align-items: flex-end;
  gap: 10px;
  min-width: 0;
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
  flex: 1;
  min-width: 0;
  padding: 12px 15px;
  background: var(--color-night);
  border: 1px solid rgb(var(--rgb-blue-light) / 0.3);
  border-radius: var(--radius-m) var(--radius-m) var(--radius-m) 6px;
  color: var(--color-white);
  box-shadow: 0 10px 24px rgb(var(--rgb-footer-night) / 0.32);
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
  margin: 0 0 4px;
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.3;
}

.nat-assistant__sub {
  margin: 0;
  color: var(--color-night-text);
  font-size: var(--text-s);
  line-height: 1.45;
}

.nat-assistant__feed {
  display: flex;
  flex: 0 1 auto;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  padding: 2px 2px 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgb(var(--rgb-blue-light) / 0.35) transparent;
}

.nat-assistant__feed--fade {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 18px, #000 100%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 18px, #000 100%);
}

.nat-assistant__msg {
  max-width: 84%;
  padding: 12px 15px;
  border-radius: var(--radius-m);
  font-size: var(--text-s);
  line-height: 1.5;
  box-shadow: 0 10px 24px rgb(var(--rgb-footer-night) / 0.3);
}

.nat-assistant__msg--user {
  align-self: flex-end;
  background: var(--color-blue-action);
  color: var(--color-white);
  border-bottom-right-radius: 6px;
  transform-origin: right bottom;
  animation: nat-assistant-bubble 0.36s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.nat-assistant__msg--bot {
  align-self: flex-start;
  background: var(--color-night);
  border: 1px solid rgb(var(--rgb-blue-light) / 0.3);
  color: var(--color-white);
  border-bottom-left-radius: 6px;
  transform-origin: left bottom;
  animation: nat-assistant-bubble 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.nat-assistant__msg-title {
  display: block;
  margin-bottom: 5px;
  color: var(--color-white);
  font-size: var(--text-s);
  font-weight: 700;
}

.nat-assistant__msg-text {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: break-word;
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

.nat-assistant__faq {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 7px;
}

.nat-assistant__faq-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.34);
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-footer-night) / 0.88);
  color: var(--color-blue-light);
  font-family: var(--font-body);
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
  transition: color 0.15s ease, border-color 0.15s ease;
}

@media (hover: hover) {
  .nat-assistant__faq-toggle:hover {
    color: var(--color-white);
    border-color: var(--color-blue-light);
  }
}

.nat-assistant__chips {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 7px;
}

.nat-assistant__chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 10px 14px;
  border: 1px solid rgb(var(--rgb-blue-light) / 0.36);
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-footer-night) / 0.92);
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: var(--text-s);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 8px 20px rgb(var(--rgb-footer-night) / 0.28);
  opacity: 0;
  transform: translateY(24px) scale(0.92);
  transition: opacity 0.14s ease, transform 0.18s ease;
}

.nat-assistant--open .nat-assistant__chip {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    opacity 0.24s ease calc(0.24s + var(--chip-index, 0) * 0.07s),
    transform 0.4s cubic-bezier(0.34, 1.4, 0.64, 1) calc(0.24s + var(--chip-index, 0) * 0.07s);
}

.nat-assistant__chips--inline {
  /* Две с половиной строки по 44px: обрезанная третья показывает, что список прокручивается */
  max-height: 124px;
  scrollbar-width: thin;
  scrollbar-color: rgb(var(--rgb-blue-light) / 0.35) transparent;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.nat-assistant__chips--inline .nat-assistant__chip {
  flex-shrink: 0;
  opacity: 1;
  transform: none;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;

  // Список с прокруткой обрезал бы рамку фокуса снаружи кнопки
  &:focus-visible {
    outline-offset: -3px;
  }
}

@media (hover: hover) {
  .nat-assistant__chip:hover {
    border-color: var(--color-blue-light);
    background: var(--color-text);
  }
}

.nat-assistant__chip-text {
  min-width: 0;
}

.nat-assistant__chip-arrow {
  flex-shrink: 0;
  color: var(--color-blue-light);
  font-weight: 700;
}

.nat-assistant__privacy {
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--radius-s);
  background: var(--color-night);
  color: var(--color-white);
  font-size: var(--text-xs);
  line-height: 1.4;
}

.nat-assistant__composer {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding: 4px 4px 4px 16px;
  background: var(--color-night);
  border: 1px solid rgb(var(--rgb-blue-light) / 0.36);
  border-radius: var(--radius-pill);
  box-shadow: 0 12px 30px rgb(var(--rgb-footer-night) / 0.44);
  cursor: text;
  opacity: 0;
  transform: translateY(36px) scale(0.94);
  transition: opacity 0.15s ease, transform 0.2s ease;
}

.nat-assistant--open .nat-assistant__composer {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    opacity 0.26s ease 0.2s,
    transform 0.42s cubic-bezier(0.34, 1.3, 0.64, 1) 0.2s,
    border-color 0.15s ease;
}

.nat-assistant__composer:focus-within {
  border-color: var(--color-blue-light);
}

.nat-assistant__composer:has(.nat-assistant__input:focus-visible) {
  outline: 3px solid var(--focus-color);
  outline-offset: 2px;
}

.nat-assistant__input {
  flex: 1;
  align-self: stretch;
  min-width: 0;
  padding: 8px 4px 8px 0;
  border: none;
  background: transparent;
  color: var(--color-white);
  font-family: var(--font-body);
  font-size: var(--text-m);
  outline: none;

  @include tablet {
    font-size: var(--text-s);
  }
}

.nat-assistant__input::placeholder {
  color: var(--color-night-text);
}

.nat-assistant__send {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  background: var(--color-blue-action);
  color: var(--color-white);
  font-size: var(--text-l);
  font-weight: 700;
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
    transform: translateY(-5px) rotate(2deg);
  }
}

@keyframes nat-assistant-bubble {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.84);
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
  .nat-assistant__backdrop,
  .nat-assistant__overlay,
  .nat-assistant__close,
  .nat-assistant__reset,
  .nat-assistant__faq-toggle,
  .nat-assistant__nat,
  .nat-assistant__greeting,
  .nat-assistant__chip,
  .nat-assistant__composer,
  .nat-assistant__send {
    transition: none;
  }
}
</style>
