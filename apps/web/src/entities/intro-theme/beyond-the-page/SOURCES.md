# За пределами страницы

Сцена рисуется в браузере (WebGL2) по одним и тем же секундам из `motion.ts`. Прототип с исходниками — `.claude/design/beyond-the-page-code/`.

- **Кодом:** книга и листы (`book.ts`), ближний шкаф (`shelf.ts`), камера (`camera.ts`), полёт букв (`letters.ts`), свет и обработка кадра (`shaders.ts`, `renderer.ts`).
- **`art/around.webp`, `art/front.webp`** — своя комната-библиотека, снятая в Blender вокруг стола. На распознанном слабом GPU загружаются `around-phone.webp` и `front-phone.webp` (768×384 и 1280×720, вместе 46 906 Б вместо 217 634 Б). Печать, геометрия, тиснение, материалы и версии для остальных устройств прежние.
- **`art/wood.webp`, `art/cloth.webp`, `art/weave.webp`** — материалы Poly Haven (CC0): `wood_table_001`, `book_pattern`, `rough_linen`.
- **`art/print.webp`, `art/stamp.webp`, `art/titles.webp`, `art/letters.bin`** — страницы, тиснение, названия на корешках и объёмные буквы шрифтом EB Garamond (SIL Open Font License). Сам шрифт браузеру не нужен.
- **`layout.json`** — путь камеры, места букв на странице и узор вокруг задания.
- **`art/poster-*.webp`** — первый кадр сцены, **`art/letters-*.webp`** — последний: он же фон задания. После правки сцены снять заново.
- **`thumb.webp`** — картинка для выбора стиля, кадр сцены.

Файлы в `art/` (кроме первых и последних кадров) и `layout.json` собирает `npx tsx scripts/beyond-the-page-art.ts <папка прототипа> <папка темы>`.

- **`sounds/intro.mp3`** — синтез, `npx tsx scripts/beyond-the-page-sounds.ts <папка>`. После правки `motion.ts` собрать заново.
- **`sounds/select.mp3`** — выбор ответа, короткий шелест страницы. Синтез, `npx tsx scripts/theme-click-sounds.ts <папка>`, затем `beyond-the-page.wav` переводится в MP3 через ffmpeg (`-codec:a libmp3lame -b:a 96k`). Этот же звук у темы «Бабочка».

Предпросмотр доступен на `/intro-preview?theme=beyond-the-page` в локальной среде.
