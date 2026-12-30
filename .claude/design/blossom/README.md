# Цветущая терраса

[Открыть автономное интро](../blossom.html) можно прямо с диска в браузере. Внутри одного HTML находятся сценарий, WebGL2, текстуры и шрифты. Видео и подключение к интернету не нужны. Это отдельный прототип с демонстрационным вопросом. Ответы остаются на странице до повтора или перезагрузки.

«Пропустить» сразу открывает вопрос. «Повторить» сбрасывает выбор и запускает интро с начала. При включённом в системе уменьшении движения или без WebGL2 браузер сразу показывает задание.

## Предпросмотр

- [Воспроизвести на ширине 375 пикселей](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375)
- [Сакура крупным планом](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=1.28) · [Въезд ноутбука](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=4.52) · [Чашка над книгой](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=6.26)
- [Блокнот с ручкой](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=6.62) · [Общий план](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=8.35) · [Отражение](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=10.36) · [Задание](http://127.0.0.1:3015/api/projects/blossom/preview?watch=1&width=375&at=13.4)
- [Студия Hyperframes](http://127.0.0.1:3015/#project/blossom)

Ссылки на локальный сервер действуют, пока запущен контейнер `nataskium-blossom`. В автономной сборке также можно остановиться на нужном кадре, добавив к имени файла в адресной строке `?width=375&at=8.35`. Время задаётся в секундах.

## Как изменить интро

Композиция рассчитана на 13,4 секунды, размер 720 × 1280 пикселей, формат 9∶16. Положение предметов вычисляется по времени, поэтому в студии можно перематывать сцену в обе стороны.

| Файл | За что отвечает |
| --- | --- |
| [motion.js](motion.js) | Траектории в сантиметрах, поворот крышки, опускание чашки, перекат ручки и движение камеры |
| [flowers.js](flowers.js) | Ветви, побеги в вазе, раскрытие цветков, бутоны, тычинки, листья и отделяющийся лепесток |
| [geometry.js](geometry.js) | Геометрия террасы, стола и предметов |
| [artwork.js](artwork.js) | Клавиатура, рисунок на пенке и подготовка текстуры отражения |
| [shaders.js](shaders.js) и [renderer.js](renderer.js) | Свет, тени, отражения, материалы, ветер и глубина резкости |
| [preview.js](preview.js) и [question.js](question.js) | Воспроизведение, пар над чашкой, пропуск, повтор и вопрос |

После правок выполните `node pack.mjs` из этой папки. Сборщик обновит `../blossom.html`. Если изменится длительность, синхронизируйте `duration` в `motion.js` с атрибутами дорожек и композиции в `index.html`.

## Локальная студия

Если контейнер остановлен, запустите следующую команду из корня проекта с готовым образом `hyperframes-lab`. Она открывает порт только на этом компьютере и монтирует папку интро для чтения. Подробности в [описании локальных инструментов](../../../docs/local-tools.md).

```sh
docker run --rm -d --name nataskium-blossom -p 127.0.0.1:3015:3003 -v "$PWD/.claude/design/blossom:/work/blossom:ro" hyperframes-lab sh -c 'node -e "const net=require(\"net\");net.createServer(client=>{const target=net.connect(3002,\"127.0.0.1\");client.on(\"error\",()=>target.destroy());target.on(\"error\",()=>client.destroy());client.pipe(target).pipe(client)}).listen(3003,\"0.0.0.0\")" & exec hyperframes preview blossom --no-open --foreground --port 3002'
```

Для проверки разметки используйте `docker exec nataskium-blossom hyperframes lint blossom`. Отдельные кадры можно получить командой `docker exec nataskium-blossom hyperframes snapshot blossom --at 1.28,4.52,6.26,8.35,10.36,13.4 --output /tmp/blossom-stills --no-browser-gpu --no-end`. Они остаются внутри контейнера. Папка проекта доступна только для чтения, поэтому история снимков в ней не сохраняется.

## Ресурсы

Локальные копии GSAP 3.15.1 и шрифта Onest взяты из прототипа «Солнечное утро». Условия использования GSAP указаны в [заголовке библиотеки](gsap.min.js), для Onest приложена [лицензия OFL](Onest-OFL.txt).

Изображения созданы в ImageGen и сохранены в WebP. Для берега и отражения использован предоставленный референс террасы. Ветви и предметы построены в коде. Ниже сохранены исходные запросы на английском.

<details>
<summary>coast.webp — дальний берег и море</summary>

```text
Use the reference solely to guide the landscape, perspective, and subtle lighting. Produce a new clean background plate of the real sea and land in the distance behind this scene, expanded to a wide 2:1 landscape photograph. Remove ALL foreground objects, including table, terrace, laptop, buildings in foreground, column, flowers, vase, branches, borders, and any watermark, app UI or graphic. View from high up Santorini overlooking the sea, with an unobstructed view in the middle distance. Absolutely photorealistic natural light photograph. The bright backlit sky is nearly white ivory with delicate warm pale blush near the horizon, never orange. Cool dusty mauve hazy island taking up a quarter of the picture height jutting in from the left: a steep mountain peak around the 28% height mark, reaching out into the pale sunlit Aegean water with an irregular headland tapering down at center. Bright glowing pearly cream and silver water reflecting light on the left, gently blue-gray calm sea on the right. Along the BOTTOM part of frame, a MUCH CLOSER steep slope of dark olive, ochre and stone with little clusters of white Greek houses and trees, slanting from left edge at 59% height to bottom right. The foreground slope is softly out of focus, middle distance islands lit through mist, slightly out of focus clear real photography with film grain. There is NO discernible sun. Level camera. Quiet airy cinematic atmosphere like the reference. Fill the frame, no illustration or painting, no text.
```

</details>

<details>
<summary>blossom.webp — лепестки и листья на прозрачной основе</summary>

```text
A square 2-by-2 texture atlas for a realistic 3D botanical model. Macro photograph, four separate flat scanned plant parts isolated on a transparent background. Perfectly aligned, four equal square quadrants with generous transparent gutters around all parts. TOP LEFT a single translucent pale pink Japanese cherry blossom PETAL, TOP RIGHT one vivid rose-pink wild cherry PETAL. These are individual flower petals, NOT whole flowers. Each petal is a lovely broad teardrop, rounded scalloped upper edge with a little notch, narrow point of attachment facing DOWN at the centre, natural radial veins fanning from deep magenta at the narrow base to palest pink at the broad top, beautiful fine silk texture. BOTTOM LEFT a single small pointed lanceolate olive green cherry tree LEAF, BOTTOM RIGHT one fresh spring green oval pointed cherry tree LEAF. Two leaves total, tips pointing UP, base DOWN, midrib vertical, finely serrated, real leaf veins visible. Each of the four individual parts is centred inside its own quadrant, filling 82% of its height. Orthographic overhead scan, even diffuse transmitted lighting, no stems, no background, no cast shadows, no words, borders or labels. Photorealistic detail.
```

</details>

<details>
<summary>canopy.webp — цветущая крона для отражения в стекле</summary>

```text
Create a photoreal outdoor environment texture showing what is behind the camera of this reference photo, specifically the PINK FLOWERING BRANCHES that would be reflected in the laptop. Show ONLY the actual natural flowering canopy itself in daylight against a very pale luminous gray-blue sky. A beautiful much closer view up into the same airy delicate wild pink crabapple-like blossom branches from the reference, with thin arching dark brown woody branches and a few irregular sprigs of fresh olive-green leaves, natural five petal rich rose-pink bloom clusters, a few dark pink buds dangling, small details, backlit petals, natural photographic high contrast, warm and subtle diffused light, not flat. A sturdy stem comes in at the bottom left, forks across the middle to the upper right, smaller crooked curved branches reaching to the left and into the middle right. Several large clusters near the CENTER, slightly RIGHT of center, and across the right half of the photo so a close crop there will have both flowers and dark woody stems. Attractive irregular gaps of light sky, botanical realism, same scale as a close view of a branch 40cm across. Photo in landscape 3:2, sharp focus on the blossoms in the middle, light breeze. Only the flowers, twigs, leaves and empty SKY. Absolutely no table, computer, building, sun disk, sea, image borders, icons, words or watermarks, no dark filter, no reflective surface.
```

</details>

<details>
<summary>dusk.webp — обои дисплея и фон вопроса</summary>

```text
Full bleed LANDSCAPE 16:10 fine-art photograph, luminous quiet sunset over Aegean islands seen through the branches of a pink flowering tree. A dreamy new desktop wallpaper in blush, cream, warm rose, muted lavender and dusty blue. A beautifully detailed woody branch of wild cherry with vivid delicate translucent pink blossoms and tiny buds runs diagonally from upper RIGHT across the top 24% all the way to the center and left, sprays of flowers hanging over the center near the top edge, finest golden stamens, olive green young leaves and twisting fine twigs. A separate close foreground spray of pink flowers climbs from bottom LEFT across the bottom edge toward bottom center in soft bokeh. The middle third of the picture is open air and water, uncluttered peach sky with softly blurred lavender mountain islands far away and a single pearly path of sunset reflections across the sea. Dreamy but photographic and sophisticated, shallow depth of field, backlit petals, gentle highlights. Important: the central vertical strip of this wide image will also be used as a phone wallpaper crop, so include flowers at TOP CENTER, framing empty middle; keep branches visible on the right half too. Only the outdoor scenery. No objects, laptop, people, words, UI, text or watermark.
```

</details>

<details>
<summary>aegean.webp — запасная панорама, исключена из сборки</summary>

```text
Ultra wide landscape 2.4:1 high-end editorial travel photograph, a serene view from high on a Greek island cliff looking straight out over a huge open expanse of Aegean sea during pastel peach sunset. This is the unobstructed background of a romantic terrace scene. A luminous champagne sky with a few very thin pink clouds occupies the top 40% of the image. Low sun just outside frame, diffuse golden pearly light from the upper LEFT, gold silver streaks sparkling over the water at the left third. At the distant horizon, soft hazy lavender-blue mountainous islands at varying distances, low and long with gently sloping shapes disappear into the air. Muted soft blue and pale apricot water, real small ripples, calm daylight, a single tiny white sail in the vast sea. Along the BOTTOM quarter only, a sloping dark olive hillside on left dotted with little whitewashed Cycladic houses and stairs far below, with a second smaller rocky promontory at the far right. The middle of the scene is entirely open water and distant islands. Beautiful warm analog film colors, soft and airy but good tonal separation, natural photographic texture. Perfectly level, no dramatic contrast. No near foreground at all, no terrace, no furniture, no railing, no wall, no flowers, no people, no words, no overlays, no frame. Real photography, not a painting.
```

</details>
