import { spawnSync } from 'node:child_process'
import { z } from 'zod'

const ACCEPTED_ESBUILD_ADVISORY = 'https://github.com/advisories/GHSA-g7r4-m6w7-qqqr'

const reportSchema = z.object({
  auditReportVersion: z.literal(2),
  vulnerabilities: z.record(z.string(), z.object({
    via: z.array(z.union([z.string(), z.object({ url: z.string() })])),
    severity: z.enum(['info', 'low', 'moderate', 'high', 'critical']),
  })),
  metadata: z.object({ vulnerabilities: z.object({ high: z.int(), critical: z.int(), moderate: z.int() }) }),
})

const command = spawnSync('npm', ['audit', '--json', '--audit-level=high'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
if (command.status !== 0 && command.status !== 1) throw new Error('npm audit failed')
const report = reportSchema.parse(JSON.parse(command.stdout))
const totals = report.metadata.vulnerabilities
console.log('npm audit', totals)
for (const [name, { severity, via }] of Object.entries(report.vulnerabilities)) {
  if (name === 'esbuild') {
    const accepted = severity === 'low' && via.length === 1 && typeof via[0] !== 'string' && via[0]?.url === ACCEPTED_ESBUILD_ADVISORY
    if (accepted) continue
    console.error('Unexpected esbuild advisory')
    process.exitCode = 1
  }
  if (severity === 'moderate') console.warn('Moderate:', name)
  if (severity === 'high' || severity === 'critical') {
    console.error(severity, name)
    process.exitCode = 1
  }
}
if (command.status !== 0 || totals.high || totals.critical) process.exitCode = 1
