# Пески времени

Сцена, фигуры и звук сделаны для Nataskium, чужих моделей, картинок и записей нет.

- **`intro.mp4`** — чистая дорожка `sands01/scene.mp4` из прототипа Blender и HyperFrames `sands-v1.zip`, без демонстрационного вопроса. Упаковка через `ffmpeg -i scene.mp4 -an -c:v copy -movflags +faststart intro.mp4`. При отсутствии поддержки H.264 используется WebGL.
- **`poster.webp`, `poster-portrait.webp`, `preview.webp`** — первый кадр ролика, его центральная область 304×540 и миниатюра 480×270.
- **`dunes.webp`** — последний кадр `intro.mp4` (`cwebp -q 94`). Кадрирование совпадает с видео, чтобы горизонт оставался неподвижным.
- **`hourglass.webp`** — песочные часы на прозрачном фоне из ImageGen по первому кадру ролика (`cwebp -resize 0 960 -q 90`).
- **`game-bg.webp`, `game-bg-portrait.webp`** — предыдущий вариант с циферблатом, сохранён для сравнения.
- **`intro.mp3`:** синтез, `npx tsx scripts/sands-of-time-sounds.ts intro.wav`, затем `lame -m j -b 128 intro.wav intro.mp3`. Моменты берутся из `timing.ts`: после его правки звук собрать заново.
- **`rustle.mp3`** — шелест песка при выборе ответа, 2,1 с. Создан в Sound, обработан в FFmpeg и сжат в моно через LAME. Звуки правильного и неправильного ответа общие с темой Nataskium (`nataskium/sounds/SOURCES.md`).
