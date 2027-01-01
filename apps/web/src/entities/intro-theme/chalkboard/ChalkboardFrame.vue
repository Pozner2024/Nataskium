<template>
  <div class="chalkboard-frame" aria-hidden="true">
    <div class="chalkboard-frame__image" />
  </div>
</template>

<style scoped lang="scss">
.chalkboard-frame {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  container: chalkboard-frame / size;

  &__image {
    position: absolute;
    inset: 0;
    background-position: center;
    background-size: 100% 100%;
    background-repeat: no-repeat;
  }
}

// A portrait tablet can display a landscape stage until fullscreen is opened.
@container chalkboard-frame (aspect-ratio <= 3/5) {
  .chalkboard-frame__image { background-image: url('./board-phone.webp'); }
}

@container chalkboard-frame (3/5 < aspect-ratio <= 1/1) {
  .chalkboard-frame__image { background-image: url('./board-tablet-portrait.webp'); }
}

@container chalkboard-frame (1/1 < aspect-ratio <= 3/2) {
  .chalkboard-frame__image { background-image: url('./board-tablet.webp'); }
}

@container chalkboard-frame (aspect-ratio > 3/2) {
  .chalkboard-frame__image { background-image: url('./board-wide.webp'); }
}

@supports not (container-type: size) {
  .chalkboard-frame__image { background-image: url('./board-wide.webp'); }

  @media (max-aspect-ratio: 3/2) {
    .chalkboard-frame__image { background-image: url('./board-tablet.webp'); }
  }

  @media (max-aspect-ratio: 1/1) {
    .chalkboard-frame__image { background-image: url('./board-tablet-portrait.webp'); }
  }

  @media (max-aspect-ratio: 3/5) {
    .chalkboard-frame__image { background-image: url('./board-phone.webp'); }
  }
}
</style>
