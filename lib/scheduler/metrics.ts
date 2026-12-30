import { IDLE, type ProcessResult, type ScheduleResult } from './types'

export interface ProcessSummary extends ProcessResult {
  response: number
}

export interface ScheduleSummary {
  rows: ProcessSummary[]
  avgResponse: number
  utilization: number
}

/** Derives response time and CPU utilization from the backend's Gantt output. */
export function summarize(result: ScheduleResult): ScheduleSummary {
  const firstStart = new Map<string, number>()
  let busy = 0
  for (const seg of result.gantt) {
    if (seg.pid === IDLE) continue
    busy += seg.end - seg.start
    if (!firstStart.has(seg.pid)) firstStart.set(seg.pid, seg.start)
  }
  const rows = result.results.map((r) => ({ ...r, response: (firstStart.get(r.pid) ?? r.arrival) - r.arrival }))
  const avgResponse = rows.length ? rows.reduce((a, r) => a + r.response, 0) / rows.length : 0
  const utilization = result.makespan > 0 ? (busy / result.makespan) * 100 : 0
  return { rows, avgResponse, utilization }
}

export const fmt = (n: number) => (Math.round(n * 100) / 100).toString()
