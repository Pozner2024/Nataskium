<template>
  <div v-if="block" class="combo-ro-editor">
    <label class="combo-ro-editor__label" :for="`combo-ro-prompt-${index}`">
      {{ t('teacher.rankOrderEditor.promptLabel') }}
    </label>
    <input
      :id="`combo-ro-prompt-${index}`"
      v-model="block.content.prompt"
      class="combo-ro-editor__input"
      type="text"
      :maxlength="RANK_ORDER_PROMPT_MAX_LENGTH"
      :placeholder="t('teacher.rankOrderEditor.promptPlaceholder')"
      :disabled="disabled"
      :aria-invalid="fieldError(`blocks.${index}.content.prompt`) !== undefined"
      :aria-describedby="fieldError(`blocks.${index}.content.prompt`) ? comboErrorId(`blocks.${index}.content.prompt`) : undefined"
    >
    <p v-if="fieldError(`blocks.${index}.content.prompt`)" :id="comboErrorId(`blocks.${index}.content.prompt`)" class="combo-ro-editor__error" role="alert">
      {{ fieldError(`blocks.${index}.content.prompt`) }}
    </p>

    <div class="combo-ro-editor__labels">
      <div class="combo-ro-editor__field">
        <label class="combo-ro-editor__label" :for="`combo-ro-start-${index}`">
          {{ t('teacher.rankOrderEditor.startLabel') }}
        </label>
        <input
          :id="`combo-ro-start-${index}`"
          v-model="block.content.startLabel"
          class="combo-ro-editor__input"
          type="text"
          :maxlength="RANK_ORDER_LABEL_MAX_LENGTH"
          :placeholder="t('teacher.rankOrderEditor.startPlaceholder')"
          :disabled="disabled"
          :aria-invalid="fieldError(`blocks.${index}.content.startLabel`) !== undefined"
          :aria-describedby="fieldError(`blocks.${index}.content.startLabel`) ? comboErrorId(`blocks.${index}.content.startLabel`) : undefined"
        >
        <p v-if="fieldError(`blocks.${index}.content.startLabel`)" :id="comboErrorId(`blocks.${index}.content.startLabel`)" class="combo-ro-editor__error" role="alert">
          {{ fieldError(`blocks.${index}.content.startLabel`) }}
        </p>
      </div>

      <div class="combo-ro-editor__field">
        <label class="combo-ro-editor__label" :for="`combo-ro-end-${index}`">
          {{ t('teacher.rankOrderEditor.endLabel') }}
        </label>
        <input
          :id="`combo-ro-end-${index}`"
          v-model="block.content.endLabel"
          class="combo-ro-editor__input"
          type="text"
          :maxlength="RANK_ORDER_LABEL_MAX_LENGTH"
          :placeholder="t('teacher.rankOrderEditor.endPlaceholder')"
          :disabled="disabled"
          :aria-invalid="fieldError(`blocks.${index}.content.endLabel`) !== undefined"
          :aria-describedby="fieldError(`blocks.${index}.content.endLabel`) ? comboErrorId(`blocks.${index}.content.endLabel`) : undefined"
        >
        <p v-if="fieldError(`blocks.${index}.content.endLabel`)" :id="comboErrorId(`blocks.${index}.content.endLabel`)" class="combo-ro-editor__error" role="alert">
          {{ fieldError(`blocks.${index}.content.endLabel`) }}
        </p>
      </div>
    </div>

    <div class="combo-ro-editor__head">
      <span class="combo-ro-editor__label">{{ t('teacher.rankOrderEditor.itemsHeading') }}</span>
      <span class="combo-ro-editor__counter">
        {{ t('teacher.rankOrderEditor.itemsCount', { count: block.content.items.length, max: MAX_RANK_ORDER_ITEMS }) }}
      </span>
    </div>

    <ol class="combo-ro-editor__items">
      <li v-for="(item, itemIdx) in block.content.items" :key="itemKey(item)" class="combo-ro-editor__item">
        <div class="combo-ro-editor__item-head">
          <span class="combo-ro-editor__item-num">{{ t('teacher.rankOrderEditor.itemLabel', { n: itemIdx + 1 }) }}</span>
          <div class="combo-ro-editor__item-controls">
            <button
              class="combo-ro-editor__move"
              type="button"
              :disabled="itemIdx === 0 || disabled"
              :aria-label="t('teacher.rankOrderEditor.moveUp')"
              @click="store.moveRankOrderItem(index, itemIdx, itemIdx - 1)"
            >
              ↑
            </button>
            <button
              class="combo-ro-editor__move"
              type="button"
              :disabled="itemIdx === block.content.items.length - 1 || disabled"
              :aria-label="t('teacher.rankOrderEditor.moveDown')"
              @click="store.moveRankOrderItem(index, itemIdx, itemIdx + 1)"
            >
              ↓
            </button>
            <button
              class="combo-ro-editor__remove"
              type="button"
              :disabled="block.content.items.length <= MIN_RANK_ORDER_ITEMS || disabled"
              @click="store.removeRankOrderItem(index, itemIdx)"
            >
              {{ t('teacher.rankOrderEditor.removeItem') }}
            </button>
          </div>
        </div>

        <input
          v-model="item.text"
          class="combo-ro-editor__input"
          type="text"
          :maxlength="RANK_ORDER_ITEM_TEXT_MAX_LENGTH"
          :placeholder="t('teacher.rankOrderEditor.itemTextPlaceholder')"
          :disabled="disabled"
          :aria-invalid="fieldError(`blocks.${index}.content.items.${itemIdx}.text`) !== undefined"
          :aria-describedby="fieldError(`blocks.${index}.content.items.${itemIdx}.text`) ? comboErrorId(`blocks.${index}.content.items.${itemIdx}.text`) : undefined"
        >
        <p v-if="fieldError(`blocks.${index}.content.items.${itemIdx}.text`)" :id="comboErrorId(`blocks.${index}.content.items.${itemIdx}.text`)" class="combo-ro-editor__error" role="alert">
          {{ fieldError(`blocks.${index}.content.items.${itemIdx}.text`) }}
        </p>

        <ImageField
          variant="card"
          :image-url="store.imageUrlOf(item.imageId)"
          :source-file="store.imageSourceOf(item.imageId)"
          :label="t('teacher.rankOrderEditor.itemImageLabel', { n: itemIdx + 1 })"
          :disabled="disabled"
          :upload="uploadImage"
          @change="(img, src) => store.setRankOrderItemImage(index, itemIdx, img, src)"
        />
        <p v-if="fieldError(`blocks.${index}.content.items.${itemIdx}.imageId`)" :id="comboErrorId(`blocks.${index}.content.items.${itemIdx}.imageId`)" class="combo-ro-editor__error" role="alert">
          {{ fieldError(`blocks.${index}.content.items.${itemIdx}.imageId`) }}
        </p>
      </li>
    </ol>

    <p v-if="fieldError(`blocks.${index}.content.items`)" :id="comboErrorId(`blocks.${index}.content.items`)" class="combo-ro-editor__error" role="alert">
      {{ fieldError(`blocks.${index}.content.items`) }}
    </p>

    <button
      v-if="block.content.items.length < MAX_RANK_ORDER_ITEMS"
      class="combo-ro-editor__add"
      type="button"
      :disabled="disabled"
      @click="store.addRankOrderItem(index)"
    >
      + {{ t('teacher.rankOrderEditor.addItem') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import {
  MAX_RANK_ORDER_ITEMS,
  MIN_RANK_ORDER_ITEMS,
  RANK_ORDER_ITEM_TEXT_MAX_LENGTH,
  RANK_ORDER_LABEL_MAX_LENGTH,
  RANK_ORDER_PROMPT_MAX_LENGTH,
  type ComboBlock,
} from '@nataskium/shared/schemas'
import { computed, toRaw } from 'vue'
import { useI18n } from '#imports'
import type { UploadedImage } from '@/entities/quiz'
import { ImageField } from '@/features/image-field'
import { comboErrorId } from '../comboErrors'
import { useComboEditorStore } from '../store'

type RankOrderBlock = Extract<ComboBlock, { kind: 'rankorder' }>

const props = defineProps<{
  index: number
  disabled: boolean
  fieldError: (path: string) => string | undefined
  uploadImage: (file: File) => Promise<UploadedImage>
}>()

const { t } = useI18n()
const store = useComboEditorStore()
const block = computed<RankOrderBlock | null>(() => {
  const candidate = store.activity.blocks[props.index]
  return candidate?.kind === 'rankorder' ? candidate : null
})

const itemKeys = new WeakMap<object, number>()
let nextItemKey = 0

function itemKey(item: RankOrderBlock['content']['items'][number]): number {
  const raw = toRaw(item)
  const known = itemKeys.get(raw)
  if (known !== undefined) return known
  itemKeys.set(raw, nextItemKey)
  return nextItemKey++
}
</script>

<style scoped lang="scss">
@use '@/assets/styles/mixins' as *;

.combo-ro-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.combo-ro-editor__label {
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}

.combo-ro-editor__input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid rgb(var(--rgb-night) / 0.18);
  border-radius: var(--radius-s);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-size: var(--text-m);

  &[aria-invalid='true'] {
    border-color: var(--color-orange-dark);
  }
}

.combo-ro-editor__labels {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.combo-ro-editor__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.combo-ro-editor__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.combo-ro-editor__counter {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 600;
}

.combo-ro-editor__items {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.combo-ro-editor__item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgb(var(--rgb-night) / 0.1);
  border-radius: var(--radius-s);
  background: rgb(var(--rgb-blue) / 0.03);
}

.combo-ro-editor__item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.combo-ro-editor__item-num {
  color: var(--color-text-muted);
  font-size: var(--text-s);
  font-weight: 700;
}

.combo-ro-editor__item-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.combo-ro-editor__move {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid rgb(var(--rgb-night) / 0.14);
  border-radius: var(--radius-xs);
  background: var(--color-white);
  color: var(--color-text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
}

.combo-ro-editor__remove {
  @include editor-remove-button;
}

.combo-ro-editor__add {
  @include editor-add-button-small;

  align-self: flex-start;
}

.combo-ro-editor__error {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 600;
}
</style>
