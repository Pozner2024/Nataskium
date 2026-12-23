@AGENTS.md

## Claude Code — специфика

- **Кастомные агенты:** `.claude/agents/` (после их изменения запускай `npm run sync:agents`, чтобы обновить `.agents/agents/` для Antigravity)
- **Auto Memory:** заметки накапливаются в `~/.claude/projects/-Users-natalliapazniak-Projects-Nataskium/memory/`. Это личные заметки Claude, другие агенты их не видят: решения и договорённости по проекту сразу записывать в общие файлы (`AGENTS.md`, раздел «Договорённости», пункт «Общая память»), в memory — только ссылку на них
