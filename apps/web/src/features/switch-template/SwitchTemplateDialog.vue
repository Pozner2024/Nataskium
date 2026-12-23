<template>
  <AppDialog
    v-model:open="open"
    :title="t('teacher.switchTemplateDialog.title')"
    :close-label="t('teacher.switchTemplateDialog.cancel')"
  >
    <p v-if="activity" class="switch-template-dialog__subtitle">{{ activity.title }}</p>
    <p class="switch-template-dialog__note">{{ t('teacher.switchTemplateDialog.description') }}</p>

    <p v-if="errorMessage" class="switch-template-dialog__error" role="alert">{{ errorMessage }}</p>

    <div v-if="isLoading" class="switch-template-dialog__skeletons" aria-busy="true">
      <AppSkeleton v-for="n in 4" :key="n" class="switch-template-dialog__skeleton" />
    </div>

    <p v-else-if="loadFailed" class="switch-template-dialog__empty" role="alert">
      {{ t('teacher.switchTemplateDialog.loadFailed') }}
    </p>

    <p v-else-if="details.length === 0" class="switch-template-dialog__empty">
      {{ t('teacher.switchTemplateDialog.empty') }}
    </p>

    <ul v-else class="switch-template-dialog__list">
      <li v-for="item in details" :key="item.type">
        <button
          class="switch-template-dialog__option"
          type="button"
          :disabled="convertingType !== null"
          @click="selectTemplate(item.type)"
        >
          <span class="switch-template-dialog__icon">
            <ActivityTypeIcon :type="item.type" />
          </span>
          <span class="switch-template-dialog__info">
            <span class="switch-template-dialog__name">
              {{ convertingType === item.type ? t('teacher.switchTemplateDialog.converting') : t(`gameTypes.${item.type}.name`) }}
            </span>
            <span v-if="item.keptCount < item.totalCount" class="switch-template-dialog__meta">
              {{ t('teacher.switchTemplateDialog.partialNote', { kept: item.keptCount, total: item.totalCount }) }}
            </span>
            <span v-if="item.type === 'flippairs'" class="switch-template-dialog__meta">
              {{ t('teacher.switchTemplateDialog.noGradeNote') }}
            </span>
          </span>
        </button>
      </li>
    </ul>
  </AppDialog>
</template>

<script setup lang="ts">
import {
  MAX_ACTIVITIES_PER_TEACHER,
  type ActivityKind,
  type CompatibleTemplateInfo,
  type ConvertActivityResponse,
} from '@nataskium/shared/schemas'
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { ActivityTypeIcon } from '@/entities/activity'
import { quizApi } from '@/entities/quiz'
import { ApiError, AppDialog, AppSkeleton, type PlayAuthorize } from '@/shared'

const CONFLICT_STATUS = 409
const SERVICE_UNAVAILABLE_STATUS = 503

const props = defineProps<{
  activity: { id: string; title: string; type: ActivityKind } | null
  authorize: PlayAuthorize
}>()

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  converted: [created: ConvertActivityResponse]
}>()

const { t } = useI18n()

const details = ref<CompatibleTemplateInfo[]>([])
const isLoading = ref(false)
const loadFailed = ref(false)
const convertingType = ref<ActivityKind | null>(null)
const errorMessage = ref('')

let isUnmounted = false
let loadSeq = 0
let convertSeq = 0

async function loadCompatible(activityId: string): Promise<void> {
  const seq = ++loadSeq
  isLoading.value = true
  loadFailed.value = false
  errorMessage.value = ''
  details.value = []

  try {
    const response = await props.authorize((accessToken) => quizApi.getCompatibleTemplates(activityId, accessToken))
    if (isUnmounted || seq !== loadSeq) return
    details.value = response.details
  } catch {
    if (isUnmounted || seq !== loadSeq) return
    loadFailed.value = true
  } finally {
    if (!isUnmounted && seq === loadSeq) isLoading.value = false
  }
}

watch(
  () => [open.value, props.activity?.id] as const,
  ([isOpen, activityId]) => {
    convertSeq += 1
    if (isOpen && activityId) {
      convertingType.value = null
      errorMessage.value = ''
      void loadCompatible(activityId)
    } else if (!isOpen) {
      convertingType.value = null
      errorMessage.value = ''
    }
  },
)

async function selectTemplate(targetType: ActivityKind): Promise<void> {
  if (!props.activity || convertingType.value !== null) return
  const seq = ++convertSeq
  convertingType.value = targetType
  errorMessage.value = ''
  try {
    const created = await props.authorize((accessToken) => quizApi.convert(props.activity!.id, targetType, accessToken))
    if (isUnmounted || seq !== convertSeq) return
    open.value = false
    emit('converted', created)
  } catch (error) {
    if (isUnmounted || seq !== convertSeq) return
    if (error instanceof ApiError && error.status === CONFLICT_STATUS) {
      errorMessage.value = t('teacher.switchTemplateDialog.limitReached', { max: MAX_ACTIVITIES_PER_TEACHER })
    } else if (error instanceof ApiError && error.status === SERVICE_UNAVAILABLE_STATUS) {
      errorMessage.value = t('teacher.switchTemplateDialog.storageUnavailable')
    } else {
      errorMessage.value = t('teacher.switchTemplateDialog.failed')
    }
  } finally {
    if (!isUnmounted && seq === convertSeq) convertingType.value = null
  }
}

onBeforeUnmount(() => {
  isUnmounted = true
})
</script>

<style scoped lang="scss">
.switch-template-dialog__subtitle {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-l);
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: break-word;
}

.switch-template-dialog__note {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.4;
}

.switch-template-dialog__error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-m);
  background: rgb(var(--rgb-orange) / 0.14);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 500;
  line-height: 1.4;

  &::before {
    content: '!';
    content: '!' / '';
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    margin-top: 1px;
    border-radius: 50%;
    background: var(--color-orange-dark);
    color: var(--color-white);
    font-size: var(--text-s);
    font-weight: 700;
    line-height: 1;
  }
}

.switch-template-dialog__skeletons {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.switch-template-dialog__skeleton {
  width: 100%;
  height: 54px;
  border-radius: var(--radius-m);
}

.switch-template-dialog__empty {
  margin: 4px 0 0;
  color: var(--color-text-muted);
  font-size: var(--text-m);
  line-height: 1.45;
}

.switch-template-dialog__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.switch-template-dialog__option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 52px;
  padding: 8px 12px;
  border: 2px solid rgb(var(--rgb-blue) / 0.24);
  border-radius: var(--radius-m);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;

  &:hover:not(:disabled) {
    border-color: var(--color-blue);
    background: rgb(var(--rgb-blue) / 0.06);
  }

  &:focus-visible {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}

.switch-template-dialog__icon {
  display: inline-flex;
  flex: none;
  transform: scale(0.82);
  transform-origin: center;
  margin: -4px;
}

.switch-template-dialog__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.switch-template-dialog__name {
  font-size: var(--text-m);
  font-weight: 700;
  line-height: 1.25;
}

.switch-template-dialog__meta {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  line-height: 1.3;
}

@media (prefers-reduced-motion: reduce) {
  .switch-template-dialog__option {
    transition: none;
  }
}
</style>
