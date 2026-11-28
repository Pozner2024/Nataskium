@AGENTS.md

## Claude Code — специфика

- **Кастомные агенты:** `.claude/agents/` (после их изменения запускай `npm run sync:agents`, чтобы обновить `.agents/agents/` для Antigravity)
- **Auto Memory:** заметки накапливаются в `~/.claude/projects/-Users-natalliapazniak-Projects-Nataskium/memory/`. При исправлениях или новых предпочтениях — сохранять в memory автоматически; долгоживущие правила проекта также фиксировать в `AGENTS.md`, чтобы их видел Antigravity
