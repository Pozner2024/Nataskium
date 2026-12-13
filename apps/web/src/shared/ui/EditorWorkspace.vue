<template>
  <div class="editor-workspace">
    <div v-if="$slots.notice" class="editor-workspace__notice">
      <slot name="notice" />
    </div>

    <div class="editor-workspace__grid">
      <div class="editor-workspace__main">
        <div v-if="$slots.meta" class="editor-workspace__meta">
          <slot name="meta" />
        </div>
        <slot name="main" />
      </div>

      <aside class="editor-workspace__aside">
        <div v-if="$slots.settings" class="editor-workspace__settings">
          <slot name="settings" />
        </div>
        <div v-if="$slots.actions" class="editor-workspace__actions">
          <slot name="actions" />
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
  display: flex;
  flex-direction: column;
  gap: 14px;

  @include tablet {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
    gap: 16px;
    align-items: start;
    padding: 18px 20px;
    border-radius: 22px;
    @include card-surface;
  }
}

.editor-workspace__aside {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;

  @include desktop {
    position: sticky;
    top: calc(var(--header-bar-height) + 20px);
    gap: 0;
    max-height: calc(100vh - var(--header-bar-height) - 40px);
    overflow-y: auto;
    border-radius: 22px;
    @include card-surface;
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
    position: sticky;
    bottom: 0;
    padding: 16px 18px;
    border-top: 1px solid rgb(var(--rgb-blue) / 0.14);
    background: linear-gradient(rgb(var(--rgb-blue) / 0.04), rgb(var(--rgb-blue) / 0.04)), var(--color-white);
  }
}
</style>
