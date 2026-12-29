# Пески времени

Сцена, фигуры и звук сделаны для Nataskium, чужих моделей, картинок и записей нет.

- **Сцена** — `grains/`, источники снимков и света — в `grains/SOURCES.md`.
- **`preview.webp`** — миниатюра 480×270 с первого кадра прежнего ролика (Blender).
- **`intro.mp3`:** синтез, `npx tsx scripts/sands-of-time-sounds.ts intro.wav`, затем `lame -m j -b 128 intro.wav intro.mp3`. Моменты берутся из `grains/timing.ts`: после его правки звук собрать заново. Картинку ведёт `grains/score.ts`: если меняется он, сверить с ним `MORPHS`.
- **`select-rustle.mp3`** — шелест песка при выборе ответа, 2,1 с. Создан в Sound, обработан в FFmpeg и сжат в моно через LAME.
- `select.mp3` — предыдущая версия шороха песка. Синтез через `npx tsx scripts/theme-click-sounds.ts <папка>`.
- Звуки «верно» и «неверно» общие с темой Nataskium (`nataskium/sounds/SOURCES.md`).
