# Кристаллизация

Сцена, картинки и звук сделаны для Nataskium, чужих моделей, снимков и записей нет.

- **Сцена:** прототип в студии HyperFrames — `hyperframes-lab/work/crystallization`. У ролика своя копия сцены (`src/film`), поэтому правки темы в него не попадают.
- **`plate.webp`, `around.webp`:** лаборатория и панорама света из Blender, `blender/assets.sh` в папке прототипа. Яркость линейная: шейдер возводит её в степень 2.2 и умножает на 4 и 16.
- **`poster.webp`, `poster-portrait.webp`:** рендер Blender, `blender/covers.sh` (на вертикальном закрашен блик у правого нижнего кристалла); `preview.webp` — вырезка вокруг крупного кристалла для выбора стиля.
- **`game-bg.webp`, `game-bg-portrait.webp`:** последний кадр интро 1600×900 и 900×1600. После правки `FINAL_FRAGMENT` или `gameWindow` их нужно снять заново.
- **Звук:** интро и щелчок выбора синтезирует `sounds.ts`. Сайт считает эти звуки сам, в воркере на стартовом экране (`synthesis/createSynthesis.ts`); MP3 — запас: он скачивается, если расчёт не удался или не закончился к нажатию «Начать».
- **`intro.mp3`:** `npx tsx scripts/crystallization-sounds.ts <папка>`, затем `lame -m j -b 128 intro.wav intro.mp3`. Моменты берутся из `timing.ts` и `crystals.ts`: после их правки звук собрать заново.
- `select.mp3` — выбор ответа: тонкий звон. Синтез, `npx tsx scripts/theme-click-sounds.ts <папка>`, затем `crystallization.wav` переводится в MP3 через ffmpeg (`-codec:a libmp3lame -b:a 96k`).
- Звуки «верно» и «неверно» общие с темой Nataskium (`nataskium/sounds/SOURCES.md`).
