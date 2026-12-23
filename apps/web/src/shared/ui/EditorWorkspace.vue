<template>
  <div class="editor-workspace">
    <div v-if="$slots.notice" class="editor-workspace__notice">
      <slot name="notice" />
    </div>

    <div class="editor-workspace__grid">
      <div class="editor-workspace__main">
        <slot name="guide" />
        <div v-if="$slots.meta" class="editor-workspace__meta">
          <slot name="meta" />
        </div>
        <slot name="main" />
      </div>

      <aside class="editor-workspace__aside">
        <div class="editor-workspace__rail">
          <div v-if="$slots.settings" class="editor-workspace__settings">
            <slot name="settings" />
          </div>
          <div v-if="$slots.actions" class="editor-workspace__actions">
            <slot name="actions" />
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;
@use '@/assets/styles/mixins' as *;

.editor-workspace {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;

  @include tablet {
    gap: 20px;
  }
}

.editor-workspace__notice {
  width: 100%;

  &:empty {
    display: none;
  }
}

.editor-workspace__main :slotted(.editor-cheat-sheet) {
  @include desktop {
    margin-top: 0;
  }
}

.editor-workspace__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  align-items: start;

  @include desktop {
    grid-template-columns: minmax(0, 2fr) minmax(380px, 1fr);
    gap: 28px;
  }
}

.editor-workspace__main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;

  @include tablet {
    gap: 18px;
  }
}

.editor-workspace__meta {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  padding: 14px 16px;
  border-radius: var(--radius-l);
  @include card-surface;

  @include tablet {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
    padding: 18px 20px;
  }

  > :deep(div),
  :deep(.group-select--plain) {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  :deep(.group-select--plain) {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  :deep(label) {
    margin: 0;
    font-size: var(--text-m);
    font-weight: 700;
    line-height: 1.3;
  }

  :deep(input[type='text']),
  :deep(select) {
    box-sizing: border-box;
    width: 100%;
    min-height: 52px;
    margin: 0;
    padding: 10px 14px;
    border: 2px solid rgb(var(--rgb-blue) / 0.35);
    border-radius: var(--radius-m);
    background: var(--color-white);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-m);
    font-weight: 400;
    line-height: 1.3;
  }

  :deep(select) {
    padding-inline-end: 44px;
  }

  :deep(input[type='text']::placeholder) {
    color: var(--color-text-muted);
    font-weight: 400;
  }

  :deep(input[type='text']:focus),
  :deep(select:focus) {
    border-color: var(--color-blue);
  }

  :deep(input[type='text']:focus-visible),
  :deep(select:focus-visible) {
    outline: 3px solid var(--focus-color);
    outline-offset: 2px;
  }

  :deep(input[type='text'][aria-invalid='true']),
  :deep(select[aria-invalid='true']) {
    border-color: var(--color-orange-dark);
  }
}

.editor-workspace__aside {
  min-width: 0;

  @include desktop {
    border-radius: var(--radius-l);
    @include card-surface;
  }
}

.editor-workspace__rail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;

  @include desktop {
    gap: 0;
    border-radius: inherit;
  }
}

.editor-workspace__settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;

  @include desktop {
    gap: 0;
  }
}

.editor-workspace__actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;

  @include desktop {
    flex: none;
    padding: 16px 18px;
    border-top: 1px solid rgb(var(--rgb-blue) / 0.14);
    border-radius: 0 0 calc(var(--radius-l) - 1px) calc(var(--radius-l) - 1px);
    background: linear-gradient(rgb(var(--rgb-blue) / 0.04), rgb(var(--rgb-blue) / 0.04)), var(--color-white);
  }
}
</style>
