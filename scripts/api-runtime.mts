import { cpSync, existsSync, readFileSync } from 'node:fs'

// npm ci --omit=dev сохраняет Prisma CLI через необязательную peer-зависимость клиента.
// Нативные optional-пакеты sharp и argon2 нужны в рабочем образе.
const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
for (const path of ['node_modules', 'apps/api/node_modules', 'packages/shared/node_modules']) {
  if (!existsSync(path)) continue
  cpSync(path, 'runtime/' + path, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (source) => {
      const pkg = packages[source]
      return !pkg?.devOptional && !pkg?.dev && !pkg?.link && !source.endsWith('/.bin') && !source.endsWith('/.package-lock.json')
    },
  })
}
