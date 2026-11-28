# Nataskium — Antigravity Instructions

Общие правила проекта загружаются автоматически из `AGENTS.md` в корне репозитория.

## Antigravity — специфика

- **Кастомные агенты:** `.agents/agents/` (генерируются из `.claude/agents/` командой `npm run sync:agents`; при правке ролей редактируй `.claude/agents/` и запускай синхронизацию)
- **Общие артефакты с Claude Code:** планы — `.claude/plans/`, отчёты ревью — `.claude/reviews/`, макеты — `.claude/design/`
- **Память между инструментами:** долгоживущие правила, договорённости и исправления по проекту фиксируй в `AGENTS.md`, чтобы их видел и Claude Code (для локальных предпочтений Antigravity можно использовать `/learn`)
