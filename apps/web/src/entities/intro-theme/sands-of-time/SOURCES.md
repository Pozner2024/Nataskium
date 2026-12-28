# Пески времени

Сцена, фигуры и звук сделаны для Nataskium, чужих моделей, картинок и записей нет.

- **`intro.mp4`** — чистая дорожка `sands01/scene.mp4` из прототипа Blender и HyperFrames `sands-v1.zip`, без демонстрационного вопроса. Упаковка через `ffmpeg -i scene.mp4 -an -c:v copy -movflags +faststart intro.mp4`. При отсутствии поддержки H.264 используется WebGL.
- **`poster.webp`, `poster-portrait.webp`, `preview.webp`** — первый кадр ролика, его центральная область 304×540 и миниатюра 480×270.
- **`dunes.webp`** — последний кадр `intro.mp4` (`cwebp -q 94`). Кадрирование совпадает с видео, чтобы горизонт оставался неподвижным.
- **`intro.mp3`:** синтез, `npx tsx scripts/sands-of-time-sounds.ts intro.wav`, затем `lame -m j -b 128 intro.wav intro.mp3`. Моменты берутся из `timing.ts`: после его правки звук собрать заново.
- **`select-rustle.mp3`** — шелест песка при выборе ответа, 2,1 с. Создан в Sound, обработан в FFmpeg и сжат в моно через LAME.
- `select.mp3` — предыдущая версия шороха песка. Синтез через `npx tsx scripts/theme-click-sounds.ts <папка>`.
- Звуки «верно» и «неверно» общие с темой Nataskium (`nataskium/sounds/SOURCES.md`).
