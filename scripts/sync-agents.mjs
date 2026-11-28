import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const SOURCE_DIR = path.resolve('.claude/agents')
const TARGET_DIR = path.resolve('.agents/agents')
const GENERATED_MARKER_PREFIX = '<!-- Generated from .claude/agents/'

function stripToolsBlock(frontmatter) {
  const lines = frontmatter.split(/\r?\n/)
  const kept = []
  let skippingTools = false

  for (const line of lines) {
    if (/^tools:\s*/.test(line)) {
      skippingTools = true
      continue
    }

    if (skippingTools) {
      if (/^\s+/.test(line) || line.trim() === '') continue
      skippingTools = false
    }

    kept.push(line)
  }

  return kept.join('\n').trimEnd()
}

function transformAgent(fileName, content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) {
    throw new Error(`Missing YAML frontmatter in .claude/agents/${fileName}`)
  }

  const [, rawFrontmatter, rawBody] = match
  const frontmatter = stripToolsBlock(rawFrontmatter)
  const body = rawBody.replaceAll('`CLAUDE.md`', '`AGENTS.md`').replace(/^\r?\n/, '')
  const notice = `${GENERATED_MARKER_PREFIX}${fileName} via npm run sync:agents. Edit the source file and re-run sync. -->`

  return `---\n${frontmatter}\n---\n\n${notice}\n\n${body}`
}

async function removeStaleGeneratedFiles(validNames) {
  const existing = await readdir(TARGET_DIR)
  const removed = []

  for (const entry of existing) {
    if (!entry.endsWith('.md') || validNames.has(entry)) continue

    const targetPath = path.join(TARGET_DIR, entry)
    const content = await readFile(targetPath, 'utf8')
    if (!content.includes(GENERATED_MARKER_PREFIX)) continue

    await rm(targetPath)
    removed.push(entry)
  }

  return removed
}

async function syncAgents() {
  const entries = await readdir(SOURCE_DIR)
  const agentFiles = entries.filter((entry) => entry.endsWith('.md')).sort()

  await mkdir(TARGET_DIR, { recursive: true })

  for (const fileName of agentFiles) {
    const sourcePath = path.join(SOURCE_DIR, fileName)
    const targetPath = path.join(TARGET_DIR, fileName)
    const sourceContent = await readFile(sourcePath, 'utf8')
    const transformed = transformAgent(fileName, sourceContent)
    await writeFile(targetPath, transformed, 'utf8')
  }

  const removed = await removeStaleGeneratedFiles(new Set(agentFiles))

  console.log(`Synced ${agentFiles.length} agent(s) to .agents/agents/: ${agentFiles.join(', ')}`)
  if (removed.length > 0) {
    console.log(`Removed stale generated agent(s): ${removed.join(', ')}`)
  }
}

await syncAgents()
