import { cpSync, existsSync, readFileSync } from 'node:fs'

// npm ci --omit=dev --workspace ставит и лишнее: Prisma CLI, vite и esbuild попадают через необязательные связи
// и потому, что нужны сайту. В рабочий образ копируется только то, что достижимо из зависимостей API.
type LockPackage = {
  link?: boolean
  resolved?: string
  dependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, { optional?: boolean }>
}

const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, LockPackage> }

// Как Node.js: сначала node_modules самого пакета, затем папки выше
function resolveDependency(from: string, name: string): string | null {
  for (let base = from; ; base = base.slice(0, Math.max(base.lastIndexOf('/'), 0))) {
    const path = `${base ? `${base}/` : ''}node_modules/${name}`
    if (packages[path]) return path
    if (!base) return null
  }
}

const visited = new Set<string>()

function visit(path: string): void {
  if (visited.has(path)) return
  visited.add(path)
  const pkg = packages[path]
  const isRequiredPeer = (name: string) => !pkg.peerDependenciesMeta?.[name]?.optional
  const optional = Object.keys(pkg.optionalDependencies ?? {})
  const required = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}).filter(isRequiredPeer),
  ].filter((name) => !optional.includes(name))

  for (const name of [...required, ...optional]) {
    const found = resolveDependency(path, name)
    const target = found && packages[found].link ? packages[found].resolved : found
    if (target && existsSync(target)) visit(target)
    // Необязательные пакеты sharp и argon2 для других платформ не ставятся
    else if (required.includes(name)) throw new Error(`${path}: missing dependency ${name}`)
  }
}

visit('apps/api')

for (const path of visited) {
  if (!path.includes('node_modules/')) continue
  cpSync(path, `runtime/${path}`, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (source) => source !== `${path}/node_modules`,
  })
}
