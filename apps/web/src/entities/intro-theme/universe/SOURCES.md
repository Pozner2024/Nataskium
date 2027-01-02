# Вселенная

- `globe.webp` — сферическая проекция [NASA Earth Observatory, The Blue Marble (2002)](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/), карта `land_ocean_ice_cloud_2048.jpg`. Источник данных — NASA GSFC, MODIS. Для сцены рассчитаны освещение, терминатор и атмосферное рассеяние.
- `spiral.webp` и `poster.webp` — оригинальная процедурная визуализация спиральных рукавов, звёзд и пылевых полос. Масштабы объектов и расстояния художественно сжаты.
- `intro.mp3` — оригинальное инструментальное сопровождение, созданное для Nataskium с помощью OpenAI Sound. Стерео, 9,6 секунды. В начале и конце применено плавное изменение громкости. Для сайта сжат из исходного MP3 (160 кбит/с) через ffmpeg: `-codec:a libmp3lame -b:a 64k`, длина и громкость прежние.
- `world.jpg` — исходная карта NASA для WebGL. `mist.webp` и `galaxy.webp` — процедурные текстуры из локального прототипа Hyperframes `universe-3d`.
- `world-small.webp` и `galaxy-small.webp` — копии для слабых видеокарт. Команды сборки — `cwebp -resize 1024 512 -q 94 -m 6 world.jpg -o world-small.webp` и `cwebp -noalpha -resize 1024 1024 -q 94 -m 6 galaxy.webp -o galaxy-small.webp`. Шейдер галактики использует только RGB.
- `portrait.webp`, `square.webp`, `landscape.webp` — последний кадр того же прототипа (8,85 с) в трёх пропорциях. Во время задания работает только CSS-мерцание звёзд.

- `cover-stars.webp` — статичный кадр звёздного поля из собственного шейдера `space.glsl`, без галактики; используется на обложке.

- `select.mp3` — выбор ответа: мягкий подъём тона с эхом. Синтез, `npx tsx scripts/theme-click-sounds.ts <папка>`, затем `universe.wav` переводится в MP3 через ffmpeg (`-codec:a libmp3lame -b:a 96k`).
