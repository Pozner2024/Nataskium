# Пески времени

Сцена, фигуры и звук сделаны для Nataskium, чужих моделей, картинок и записей нет.

- **Сцена:** прототип в студии HyperFrames — `hyperframes-lab/work/sands-of-time`. У ролика своя копия сцены (`src/film`, 900 тысяч песчинок и размытие движения), поэтому правки темы в него не попадают. Песок для ролика: `prebake.ts sand.bin`, затем `node src/build.mjs`.
- **`poster.webp`, `poster-portrait.webp`:** кадры того же рендера (`preview.webp` — уменьшенный для выбора стиля), `node src/cover.mjs` в папке прототипа.
- **`game-bg.webp`, `game-bg-portrait.webp`:** горизонтальный и вертикальный фоны с песчаным циферблатом без минутных штрихов. Созданы в ImageGen, конвертированы через `cwebp -q 87`. Проявляются при расхождении волны.
- **`intro.mp3`:** синтез, `npx tsx scripts/sands-of-time-sounds.ts intro.wav`, затем `lame -m j -b 128 intro.wav intro.mp3`. Моменты берутся из `timing.ts`: после его правки звук собрать заново.
- Звуки ответов общие с темой Nataskium (`nataskium/sounds/SOURCES.md`).
