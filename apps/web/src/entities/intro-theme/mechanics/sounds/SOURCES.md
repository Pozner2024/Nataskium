# Звуки «Механики»

Все файлы синтезированы скриптом `scripts/mechanics-sounds.ts` специально для Nataskium. Чужих записей и сэмплов нет, лицензия — как у проекта.

Пересборка: сначала WAV во временную папку, затем MP3 (ffmpeg есть в локальном образе `hyperframes-lab`):

```sh
node scripts/mechanics-sounds.ts /tmp/mechanics-sounds
docker run --rm --network none -v /tmp/mechanics-sounds:/work --entrypoint sh hyperframes-lab -c \
  'cd /work; for f in *.wav; do ffmpeg -y -loglevel error -i $f -codec:a libmp3lame -q:a 2 -map_metadata -1 -id3v2_version 0 ${f%.wav}.mp3; done'
```

Готовые MP3 скопировать сюда. Проверено декодером Chromium: начало не сдвинуто (0 мс), пики отличаются от WAV не больше чем на 0,2 дБ.

- `roll.mp3` — шар катится по стеклу: фильтрованный шум, громкость и высота растут со скоростью из `motion.ts`. При изменении длины плоскости или g файл нужно пересобрать.
- `lever.mp3` — шар бьёт по рычагу, затем рычаг касается упора.
- `strike.mp3` — удар шаров маятника Ньютона: затухающие негармонические колебания стали. Он же, тише, при смене вопроса.
- `switch.mp3` — щелчок кнопки. Он же, тише, когда шар отпускают и ловят при смене вопроса.
- `card.mp3` — мягкий аккорд при появлении карточки задания.
- `select.mp3`, `correct.mp3`, `wrong.mp3` — выбор, верный и неверный ответ.
