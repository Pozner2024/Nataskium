# Бабочка

Сцена рисуется в браузере: прототип — `.claude/design/butterfly/studio/butterfly-return/`. Чужих моделей и картинок нет, из чужих записей — только фразы Kenney (CC0).

## Картинки (`art/`)

У каждой текстуры, кроме `mask`, два файла: `-full` для компьютера и `-small` для телефона. Вместе с маской 1,80 и 0,89 МБ.

| Файл | Что это | Происхождение |
|---|---|---|
| `garden` | вид за окнами | ImageGen, сделано для Nataskium |
| `wings` | красная бабочка | ImageGen, сделано для Nataskium |
| `materials` | бумага, дерево, корешки книг, плакат | ImageGen, сделано для Nataskium |
| `books` | обложки и ботанические рисунки | ImageGen, сделано для Nataskium; текст запроса — `studio/book-textures.md` |
| `textbook` | разворот с одиннадцатью бабочками | ImageGen, сделано для Nataskium |
| `ambient` | мягкие тени класса: в R, G и B — пол, парты и стена с доской | расчёт по геометрии, `studio/bake.mjs` |
| `mask` | номера бабочек на развороте | вырезано из `textbook`, `studio/activity-assets.mjs` |
| `sprites` | двенадцать отдельных бабочек | вырезано из `textbook` и `wings`, `studio/activity-assets.mjs` |
| `page-wide`, `page-tall` | последний кадр сцены, 1600×900 и 900×1950 | снимок прототипа |
| `poster-wide`, `poster-tall` | начало рисунка, 1600×900 и 780×1688 | снимок прототипа `butterfly-return.html`, WebP, качество 78 |

**`preview.webp`** — миниатюра 480×270: последний кадр прототипа `butterfly-return.html` (15,95 с) без карточки и кнопок. Снята при 1440×810, WebP, качество 70.

- `ambient` нельзя сжимать с потерями: три карты смешаются через общий цвет. Значения округлены (шаг 4, у малого файла 6), дальше — без потерь.
- `mask` — номера, а не картинка: один файл на оба размера, без потерь.
- `room/models.bin` — скруглённые обложки книг, сделаны для Nataskium (`models.js` прототипа).

## Звук

**`intro.mp3`** — `sound-preview.mp3` прототипа, ослабленный в 0,78 раза: с такой громкостью он играет в прототипе, а на сайте — с полной. Длина 16,02 с, сцена — 15,95 с. Карандаш и шорох бумаги синтезированы (`sound.js`). В полёте звучат обработанные фразы Pizzicato 08, 09, 10 и 11 из набора [Kenney Music Jingles](https://kenney.nl/assets/music-jingles), CC0; текст лицензии — `studio/audio-source/Kenney-License.txt`.

- **`launch.mp3`** — взлёт бабочек перед результатом, 3,05 с. Шелест крыльев синтезирован по задержкам и темпу взмахов из `reactions.ts`. Фраза ре — фа-диез — ля — ре собрана из нот Pizzicato 10 того же набора Kenney, CC0.
- **`select.mp3`** — выбор ответа: тихий щипок струны на ноте мелодии, играет с полной громкостью. Синтез, `npx tsx scripts/theme-click-sounds.ts <папка>`, затем `butterfly.wav` переводится в MP3 через ffmpeg (`-codec:a libmp3lame -b:a 64k`).
- «Верно» и «неверно» — общие `../nataskium/sounds/dot.mp3` и `wrong.mp3`.

## Пересборка

Картинки и `models.bin`, из корня проекта:

```sh
npx tsx scripts/butterfly-art.ts .claude/design/butterfly/studio/butterfly-return
```

- После правки геометрии (`room/`) тени `ambient` устаревают: внести ту же правку в прототип и пересчитать `node ../bake.mjs` из его папки.
- После правки `textbook` или `wings` — `node activity-assets.mjs` из папки `studio`, затем команда выше.
- Звук: в папке `studio` — `node render-sound.mjs`, `python3 render-flight-melody.py` (нужен FFmpeg), затем из корня проекта:

  ```sh
  docker run --rm --network none --user "$(id -u):$(id -g)" \
    -v "$PWD/.claude/design/butterfly/studio/butterfly-return:/in:ro" \
    -v "$PWD/apps/web/src/entities/intro-theme/butterfly:/out" \
    --entrypoint ffmpeg hyperframes-lab:latest \
    -y -i /in/sound-preview.mp3 -af volume=0.78 -c:a libmp3lame -b:a 64k /out/intro.mp3
  ```

- Взлёт: `npx tsx scripts/butterfly-launch-sound.ts` из корня проекта, нужен Docker с образом `hyperframes-lab`. После правки задержек или темпа взлёта в `reactions.ts` поправить их и в скрипте.
- `page-*`: открыть прототип с `?watch=1` без `activity`, выставить холсты точно по размеру кадра и вызвать `frame(motion.duration)` с камерой `activityCamera`; сглаживание включено, предел точек снят. Сжатие — WebP, качество 84.
