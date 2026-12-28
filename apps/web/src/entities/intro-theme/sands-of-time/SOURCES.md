# Пески времени

Сцена, фигуры и звук сделаны для Nataskium, чужих моделей, картинок и записей нет.

- **Сцена:** прототип в студии HyperFrames — `hyperframes-lab/work/sands-of-time`. У ролика своя копия сцены (`src/film`, 900 тысяч песчинок и размытие движения), поэтому правки темы в него не попадают. Песок для ролика: `prebake.ts sand.bin`, затем `node src/build.mjs`.
- **`poster.webp`, `poster-portrait.webp`:** кадры того же рендера (`preview.webp` — уменьшенный для выбора стиля), `node src/cover.mjs` в папке прототипа.
- **`game-bg.webp`, `game-bg-portrait.webp`:** последний кадр интро. После правки финала их нужно снять заново.
- **`intro.mp3`:** синтез, `npx tsx scripts/sands-of-time-sounds.ts intro.wav`, затем `lame -m j -b 128 intro.wav intro.mp3`. Моменты берутся из `timing.ts`: после его правки звук собрать заново.
- `select.mp3` — выбор ответа: шорох песка. Синтез, `npx tsx scripts/theme-click-sounds.ts <папка>`, затем `sands-of-time.wav` переводится в MP3 через ffmpeg (`-codec:a libmp3lame -b:a 96k`).
- Звуки «верно» и «неверно» общие с темой Nataskium (`nataskium/sounds/SOURCES.md`).
