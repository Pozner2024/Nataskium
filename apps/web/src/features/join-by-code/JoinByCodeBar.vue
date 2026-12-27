<template>
  <div ref="root" class="join-code-bar" :class="[{ 'join-code-bar--inline': inline }, { 'join-code-bar--menu': inMenu }, { 'join-code-bar--error': errorMessage !== '' }]">
    <form class="join-code-bar__form" novalidate @submit.prevent="submit">
      <label class="join-code-bar__label" :for="inputId">{{ t('joinByCode.label') }}</label>
      <span v-if="inline" class="join-code-bar__divider" aria-hidden="true" />
      <div class="join-code-bar__control">
        <div class="join-code-bar__field" :class="{ 'join-code-bar__field--error': errorMessage !== '' }">
          <input
            :id="inputId"
            v-model="rawCode"
            class="join-code-bar__input"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="go"
            :maxlength="MAX_INPUT_LENGTH"
            :placeholder="t('joinByCode.placeholder')"
            :aria-invalid="errorMessage !== '' ? 'true' : undefined"
            :aria-describedby="errorMessage !== '' ? errorId : undefined"
            :disabled="isSubmitting"
            @input="clearError"
          >
          <button
            class="join-code-bar__submit"
            type="submit"
            :disabled="isSubmitting"
            :aria-label="isSubmitting ? t('joinByCode.checking') : t('joinByCode.submit')"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
        <p v-if="errorMessage !== ''" :id="errorId" ref="error" class="join-code-bar__error" role="alert">
          <span class="join-code-bar__error-icon" aria-hidden="true">!</span>
          <span>{{ errorMessage }}</span>
        </p>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { JOIN_CODE_MAX_LENGTH, joinCodeSchema, normalizeJoinCode } from '@nataskium/shared/schemas'
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { navigateTo, useI18n, useLocalePath, useRoute } from '#imports'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'

const NOT_FOUND_STATUS = 404
const RATE_LIMITED_STATUS = 429
// Запас на пробелы/дефисы при вставке кода
const MAX_INPUT_LENGTH = JOIN_CODE_MAX_LENGTH + 4

const { inline = false, inMenu = false } = defineProps<{ inline?: boolean; inMenu?: boolean }>()

const emit = defineEmits<{
  // Код принят, дальше переход на страницу задания
  resolved: []
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()

const inputId = useId()
const errorId = useId()
const root = useTemplateRef<HTMLElement>('root')
const error = useTemplateRef<HTMLElement>('error')

const rawCode = ref('')
const isSubmitting = ref(false)
const errorMessage = ref('')

function clearError() {
  if (errorMessage.value !== '') errorMessage.value = ''
}

function onOutsidePointerDown(event: PointerEvent) {
  if (errorMessage.value === '') return
  if (root.value?.contains(event.target as Node)) return
  clearError()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') clearError()
}

async function submit() {
  if (isSubmitting.value) return
  const normalized = normalizeJoinCode(rawCode.value)
  if (!joinCodeSchema.safeParse(normalized).success) {
    errorMessage.value = t('joinByCode.invalid')
    return
  }

  isSubmitting.value = true
  errorMessage.value = ''
  try {
    const { shareToken } = await playApi.resolveCode(normalized)
    rawCode.value = ''
    emit('resolved')
    await navigateTo(localePath(`/play/${encodeURIComponent(shareToken)}`))
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === NOT_FOUND_STATUS) {
      errorMessage.value = t('joinByCode.notFound')
    } else if (cause instanceof ApiError && cause.status === RATE_LIMITED_STATUS) {
      errorMessage.value = t('joinByCode.rateLimited')
    } else {
      errorMessage.value = t('joinByCode.failed')
    }
  } finally {
    isSubmitting.value = false
  }
}

watch(() => route.fullPath, clearError)

watch(errorMessage, async (message) => {
  if (!inMenu || message === '') return
  await nextTick()
  error.value?.scrollIntoView({ block: 'nearest' })
})

onMounted(() => {
  document.addEventListener('pointerdown', onOutsidePointerDown)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsidePointerDown)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.join-code-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--join-bar-height);
  padding: 5px var(--gutter);
  border-top: 1px solid rgb(var(--rgb-green) / 0.16);
  border-bottom: 1px solid rgb(var(--rgb-green) / 0.24);
  background: linear-gradient(rgb(var(--rgb-green) / 0.08), rgb(var(--rgb-green) / 0.08)), var(--color-white);

  @include tablet {
    display: none;
  }
}

.join-code-bar__form {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  max-width: var(--container-max);
}

.join-code-bar__label {
  flex: none;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
}

.join-code-bar__divider {
  flex: none;
  width: 1px;
  height: 18px;
  background: rgb(var(--rgb-green) / 0.3);
}

.join-code-bar__control {
  position: relative;
}

.join-code-bar__field {
  position: relative;
  display: flex;
  align-items: center;
  height: 34px;
  padding: 2px 2px 2px 10px;
  border: 1.5px solid rgb(var(--rgb-green) / 0.42);
  border-radius: var(--radius-pill);
  background: var(--color-white);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &:focus-within {
    border-color: var(--color-green-dark);
    box-shadow: 0 0 0 3px rgb(var(--rgb-green) / 0.2);
  }
}

.join-code-bar__field--error {
  border-color: var(--color-orange-dark);
}

.join-code-bar__input {
  width: 110px;
  height: 100%;
  padding: 0 4px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-body);
  font-size: var(--text-m);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
  text-align: center;

  &::placeholder {
    color: var(--color-text-muted);
    font-size: var(--text-s);
    font-weight: 400;
    letter-spacing: normal;
  }

  // Фокус показывает рамка капсулы (:focus-within), своя обводка поля наезжала на кнопку
  &:focus,
  &:focus-visible {
    outline: none;
  }

  &:disabled {
    opacity: 0.65;
  }
}

.join-code-bar__submit {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--color-green);
  color: var(--color-white);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease, transform 0.2s ease;

  // Удобная зона нажатия 44×44 на мобильном внутри компактной капсулы
  &::after {
    content: '';
    position: absolute;
    inset: -8px;
  }

  svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform 0.2s ease;
  }

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: var(--color-green-dark);

      svg {
        transform: translateX(2px);
      }
    }
  }

  &:active:not(:disabled) {
    transform: scale(0.95);
  }

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
}

.join-code-bar--inline {
  display: none;
  flex: none;
  min-height: 0;
  height: 40px;
  padding: 4px 4px 4px 12px;
  border: 1px solid rgb(var(--rgb-green) / 0.35);
  border-radius: var(--radius-pill);
  background: rgb(var(--rgb-green) / 0.08);
  transition: background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;

  @include tablet {
    display: flex;
  }

  @media (hover: hover) {
    &:hover {
      border-color: rgb(var(--rgb-green) / 0.55);
    }
  }

  &:focus-within {
    border-color: var(--color-green-dark);
    background: var(--color-white);
    box-shadow: 0 0 0 3px rgb(var(--rgb-green) / 0.2);
  }

  &.join-code-bar--error {
    border-color: var(--color-orange-dark);
  }

  .join-code-bar__form {
    gap: 8px;
    width: auto;
  }

  .join-code-bar__label {
    font-size: var(--text-s);
  }

  .join-code-bar__field {
    height: auto;
    padding: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  .join-code-bar__input {
    align-self: stretch;
    width: 86px;
    height: auto;
    padding: 0 4px;
    font-size: var(--text-m);

    &::placeholder {
      font-size: var(--text-s);
    }
  }

  .join-code-bar__submit {
    width: 30px;
    height: 30px;

    &::after {
      inset: 0;
    }
  }
}

.join-code-bar__error {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: var(--z-language-menu);
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: min(260px, calc(100vw - var(--gutter) * 2));
  margin: 0;
  padding: 8px 12px;
  border: 1.5px solid var(--color-orange-dark);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
  line-height: 1.3;
  box-shadow: 0 8px 24px rgb(var(--rgb-night) / 0.14);
}

.join-code-bar__error-icon {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--color-orange-dark);
  color: var(--color-white);
  font-size: var(--text-xs);
  font-weight: 800;
}

@media (prefers-reduced-motion: reduce) {
  .join-code-bar,
  .join-code-bar__field,
  .join-code-bar__submit,
  .join-code-bar__submit svg {
    transition: none;
  }

  .join-code-bar__submit:active:not(:disabled),
  .join-code-bar__submit:hover:not(:disabled) svg {
    transform: none;
  }
}

.join-code-bar--menu {
  border-bottom: 0;
  background: none;

  .join-code-bar__form {
    flex-wrap: wrap;
    justify-content: flex-start;
  }

  .join-code-bar__control {
    flex: 1 0 100%;
  }

  .join-code-bar__field {
    width: max-content;
  }

  .join-code-bar__error {
    position: static;
    width: auto;
    max-width: none;
    margin-top: 8px;
    scroll-margin-bottom: 8px;
    box-shadow: none;
  }
}
</style>
