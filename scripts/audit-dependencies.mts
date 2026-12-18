import { spawnSync } from 'node:child_process'
import { z } from 'zod'

const reportSchema = z.object({
  auditReportVersion: z.literal(2),
  vulnerabilities: z.record(z.string(), z.object({
    severity: z.enum(['info', 'low', 'moderate', 'high', 'critical']),
  })),
  metadata: z.object({ vulnerabilities: z.object({ high: z.int(), critical: z.int(), moderate: z.int() }) }),
})

const command = spawnSync('npm', ['audit', '--json', '--audit-level=high'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
if (command.status !== 0 && command.status !== 1) throw new Error('npm audit failed')
const report = reportSchema.parse(JSON.parse(command.stdout))
const totals = report.metadata.vulnerabilities
console.log('npm audit', totals)
for (const [name, { severity }] of Object.entries(report.vulnerabilities)) {
  if (severity === 'moderate') console.warn('Moderate:', name)
  if (severity === 'high' || severity === 'critical') {
    console.error(severity, name)
    process.exitCode = 1
  }
}
if (command.status !== 0 || totals.high || totals.critical) process.exitCode = 1
