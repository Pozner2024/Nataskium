import { Session } from 'node:inspector/promises'
import { basename } from 'node:path'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { setTimeout } from 'node:timers/promises'

const RESOLUTION_MS = 1
const MONITOR_SETTLE_MS = 8
const NS_PER_MS = 1_000_000

type MeasureRequest = <T>(request: () => Promise<T>) => Promise<T>

function percentile(samples: number[], quantile: number): number {
  return samples[Math.max(0, Math.ceil(samples.length * quantile) - 1)] ?? 0
}

function formatMs(ms: number): number {
  return Number(ms.toFixed(2))
}

export async function profileRehearsal<T>(scenario: string, work: () => Promise<T>): Promise<T> {
  if (process.env.NATASKIUM_REHEARSAL_PROFILE !== '1') return work()

  const session = new Session()
  session.connect()
  try {
    await session.post('Profiler.enable')
    await session.post('Profiler.start')
    const result = await work()
    const { profile } = await session.post('Profiler.stop')
    const frames = new Map(profile.nodes.map(({ id, callFrame }) => [id, callFrame]))
    const counts = new Map<string, number>()
    for (const id of profile.samples ?? []) {
      const frame = frames.get(id)
      if (!frame || frame.functionName === '(idle)') continue
      const key = `${basename(frame.url)}:${frame.functionName || '(anonymous)'}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const busiest = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8)
    console.info(JSON.stringify({ scenario, cpuSelfSamples: busiest }))
    return result
  } finally {
    session.disconnect()
  }
}

export async function measureRehearsal<T>(
  scenario: string,
  work: (measure: MeasureRequest) => Promise<T>,
): Promise<T> {
  const requestMs: number[] = []
  const monitor = monitorEventLoopDelay({ resolution: RESOLUTION_MS })
  monitor.enable()
  try {
    // Монитор должен успеть начать выборку до короткой серии запросов.
    await setTimeout(MONITOR_SETTLE_MS)
    const start = performance.now()
    const result = await work(async (request) => {
      const requestStart = performance.now()
      try {
        return await request()
      } finally {
        requestMs.push(performance.now() - requestStart)
      }
    })
    const durationMs = performance.now() - start
    await setTimeout(MONITOR_SETTLE_MS)
    requestMs.sort((a, b) => a - b)
    if (process.env.NATASKIUM_REHEARSAL_TIMING === '1') {
      console.info(JSON.stringify({
        scenario, requests: requestMs.length, durationMs: formatMs(durationMs),
        requestP50Ms: formatMs(percentile(requestMs, 0.5)),
        requestP95Ms: formatMs(percentile(requestMs, 0.95)),
        loopSamples: monitor.count,
        loopP50Ms: formatMs(monitor.percentile(50) / NS_PER_MS),
        loopP95Ms: formatMs(monitor.percentile(95) / NS_PER_MS),
        loopMaxMs: formatMs(monitor.max / NS_PER_MS),
      }))
    }
    return result
  } finally {
    monitor.disable()
  }
}
