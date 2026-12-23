<template>
  <div class="teacher-settings">
    <section class="teacher-settings__section teacher-settings__section--profile" :aria-labelledby="`${id}-profile`">
      <div class="teacher-settings__profile-head">
        <span class="teacher-settings__avatar" aria-hidden="true">{{ initials }}</span>
        <div class="teacher-settings__profile-info">
          <h2 :id="`${id}-profile`" class="teacher-settings__profile-name">
            {{ auth.teacher?.displayName || t('teacher.settings.profile.unnamed') }}
          </h2>
          <p v-if="auth.teacher?.email" class="teacher-settings__profile-meta">{{ auth.teacher.email }}</p>
          <p v-if="joinedLabel" class="teacher-settings__profile-meta teacher-settings__profile-joined">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="3" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            <span>{{ joinedLabel }}</span>
          </p>
        </div>
        <button
          v-if="!isEditingName"
          class="teacher-settings__edit-btn"
          type="button"
          @click="startEditName"
        >
          {{ t('teacher.settings.profile.edit') }}
        </button>
      </div>

      <form v-if="isEditingName" class="teacher-settings__profile-form" @submit.prevent="saveName">
        <label class="teacher-settings__field-label" :for="`${id}-display-name`">{{ t('teacher.settings.profile.nameLabel') }}</label>
        <div class="teacher-settings__profile-controls">
          <input
            :id="`${id}-display-name`"
            v-model="draftName"
            class="teacher-settings__input"
            type="text"
            :maxlength="DISPLAY_NAME_MAX_LENGTH"
            :placeholder="t('teacher.settings.profile.namePlaceholder')"
            :disabled="isProfileLoading"
          >
          <button class="teacher-settings__save-btn" type="submit" :disabled="isProfileLoading">
            {{ isProfileLoading ? t('teacher.settings.profile.saving') : t('teacher.settings.profile.save') }}
          </button>
          <button class="teacher-settings__cancel-btn" type="button" :disabled="isProfileLoading" @click="cancelEditName">
            {{ t('teacher.settings.profile.cancel') }}
          </button>
        </div>
        <p v-if="profileError" class="teacher-settings__error" role="alert">
          {{ profileError === 'invalid' ? t('teacher.settings.profile.invalidName') : t('teacher.settings.profile.saveFailed') }}
        </p>
      </form>

      <p v-else-if="isProfileSaved" class="teacher-settings__saved" role="status">
        {{ t('teacher.settings.profile.saved') }}
      </p>
    </section>

    <section class="teacher-settings__section teacher-settings__section--language" :aria-labelledby="`${id}-language`">
      <h2 :id="`${id}-language`" class="teacher-settings__title">{{ t('teacher.settings.language.title') }}</h2>
      <LanguageSwitcher class="teacher-settings__language" />
    </section>

    <section class="teacher-settings__section teacher-settings__section--password" :aria-labelledby="`${id}-password`">
      <h2 :id="`${id}-password`" class="teacher-settings__title">{{ t('teacher.settings.password.title') }}</h2>
      <ChangePasswordForm
        v-if="hasPassword"
        :is-loading="isPasswordLoading"
        :is-done="isPasswordChanged"
        :form-error="passwordError"
        :field-errors="passwordFieldErrors"
        @submit="changePassword"
      />
      <p v-else class="teacher-settings__note">{{ t('teacher.settings.password.googleOnly') }}</p>
    </section>

    <section class="teacher-settings__section teacher-settings__section--account" :aria-labelledby="`${id}-account`">
      <h2 :id="`${id}-account`" class="teacher-settings__title">{{ t('teacher.settings.account.title') }}</h2>
      <button class="teacher-settings__logout" type="button" :disabled="auth.isLoggingOut" @click="logout">
        {{ auth.isLoggingOut ? t('header.loggingOut') : t('teacher.settings.account.logout') }}
      </button>
      <p v-if="logoutFailed" class="teacher-settings__error" role="alert">{{ t('header.logoutFailed') }}</p>
      <DeleteAccount
        v-model:open="isDeleteOpen"
        class="teacher-settings__delete"
        :has-password="hasPassword"
        :is-loading="isDeleteLoading"
        :error="deleteError"
        @confirm="deleteAccount"
        @confirm-google="deleteAccountWithGoogle"
      />
    </section>
  </div>
</template>

<script setup lang="ts">
import { DISPLAY_NAME_MAX_LENGTH } from '@nataskium/shared/schemas'
import { computed, ref, useId } from 'vue'
import { useI18n } from '#imports'
import { useAuthStore } from '@/features/auth'
import { ChangePasswordForm } from '@/features/change-password'
import { DeleteAccount } from '@/features/delete-account'
import { LanguageSwitcher } from '@/features/language-switcher'
import { useCurrentLocale } from '@/shared'
import { useTeacherSettings } from './useTeacherSettings'

const { t } = useI18n()
const locale = useCurrentLocale()
const id = useId()
const auth = useAuthStore()
const {
  isProfileLoading,
  isProfileSaved,
  profileError,
  updateProfile,
  isPasswordLoading,
  passwordError,
  passwordFieldErrors,
  isPasswordChanged,
  changePassword,
  isDeleteOpen,
  isDeleteLoading,
  deleteError,
  deleteAccount,
  deleteAccountWithGoogle,
  logoutFailed,
  logout,
} = useTeacherSettings()

const isEditingName = ref(false)
const draftName = ref('')

// Пока сессия не восстановлена, считаем, что пароль есть: форма не мигает заменой на текст про Google
const hasPassword = computed(() => auth.teacher?.hasPassword ?? true)

const initials = computed(() => {
  const name = auth.teacher?.displayName?.trim()
  if (name) {
    const words = name.split(/\s+/).filter(Boolean)
    return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase()
  }
  return (auth.teacher?.email?.trim()[0] ?? 'N').toUpperCase()
})

const joinedLabel = computed(() => {
  const raw = auth.teacher?.createdAt
  if (!raw) return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  const formatted = new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }).format(date)
  return t('teacher.settings.profile.joined', { date: formatted })
})

function startEditName() {
  draftName.value = auth.teacher?.displayName ?? ''
  profileError.value = ''
  isEditingName.value = true
}

function cancelEditName() {
  profileError.value = ''
  isEditingName.value = false
}

async function saveName() {
  const ok = await updateProfile(draftName.value)
  if (ok) isEditingName.value = false
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.teacher-settings {
  display: flex;
  flex-direction: column;
  gap: 12px;

  @include tablet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas:
      'profile profile'
      'language account'
      'password account';
    gap: 20px;
  }

  @include desktop {
    gap: 24px;
  }
}

.teacher-settings__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    padding: 24px;
  }

  @include desktop {
    padding: 28px;
  }
}

.teacher-settings__section--profile {
  @include tablet {
    grid-area: profile;
  }
}

.teacher-settings__section--language {
  @include tablet {
    grid-area: language;
  }
}

.teacher-settings__section--password {
  @include tablet {
    grid-area: password;
  }
}

.teacher-settings__section--account {
  @include tablet {
    grid-area: account;
  }
}

.teacher-settings__profile-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.teacher-settings__avatar {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--color-blue-action);
  color: var(--color-white);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;

  @include tablet {
    width: 64px;
    height: 64px;
    font-size: var(--text-2xl);
  }
}

.teacher-settings__profile-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 180px;
}

.teacher-settings__profile-name {
  margin: 0;
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.teacher-settings__profile-meta {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.teacher-settings__profile-joined {
  display: inline-flex;
  align-items: center;
  gap: 6px;

  svg {
    flex: none;
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.teacher-settings__edit-btn {
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.18);
    }
  }
}

.teacher-settings__profile-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
}

.teacher-settings__field-label {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.teacher-settings__profile-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.teacher-settings__input {
  flex: 1 1 200px;
  max-width: 320px;
  min-height: 44px;
  padding: 0 12px;
  border: 1.5px solid rgb(var(--rgb-blue) / 0.28);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);

  &:focus {
    outline: none;
    border-color: var(--color-blue);
    box-shadow: 0 0 0 3px rgb(var(--rgb-blue) / 0.16);
  }
}

.teacher-settings__save-btn {
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-s);
  background: var(--color-blue-action);
  color: var(--color-white);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover:not(:disabled) {
      background: var(--color-blue-dark);
    }
  }

  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
}

.teacher-settings__cancel-btn {
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-s);
  background: transparent;
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  cursor: pointer;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-text) / 0.06);
      color: var(--color-text);
    }
  }
}

.teacher-settings__error {
  margin: 0;
  color: var(--color-orange-dark);
  font-size: var(--text-s);
  font-weight: 600;
}

.teacher-settings__saved {
  margin: 0;
  color: var(--color-green-dark);
  font-size: var(--text-s);
  font-weight: 600;
}

.teacher-settings__title {
  margin: 0;
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
}

.teacher-settings__note {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
  line-height: 1.45;
}

.teacher-settings__logout {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.16);
    }
  }
}

.teacher-settings__delete {
  margin-top: 4px;
}

@media (prefers-reduced-motion: reduce) {
  .teacher-settings__edit-btn,
  .teacher-settings__logout {
    transition: none;
  }
}
</style>
