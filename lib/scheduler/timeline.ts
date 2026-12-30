import { IDLE, type GanttSegment, type ScheduleResult } from './types'

export function segmentAt(gantt: GanttSegment[], time: number): GanttSegment | undefined {
  return gantt.find((s) => time >= s.start && time < s.end)
}

export function runningPidAt(gantt: GanttSegment[], time: number): string | null {
  const seg = segmentAt(gantt, time)
  return seg && seg.pid !== IDLE ? seg.pid : null
}

/**
 * Returns a contiguous, time-ordered timeline starting at 0: any uncovered interval
 * (before the first segment or between segments) becomes an explicit IDLE segment,
 * and zero-length segments are dropped. Scheduled segments are never altered.
 */
export function normalizeGantt(gantt: GanttSegment[]): GanttSegment[] {
  const sorted = gantt.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start)
  const out: GanttSegment[] = []
  let cursor = 0
  const push = (seg: GanttSegment) => {
    const prev = out[out.length - 1]
    if (prev && prev.pid === IDLE && seg.pid === IDLE && prev.end === seg.start) prev.end = seg.end
    else out.push({ ...seg })
  }
  for (const s of sorted) {
    if (s.start > cursor) push({ pid: IDLE, start: cursor, end: s.start })
    push(s)
    cursor = Math.max(cursor, s.end)
  }
  return out
}

/** The single time axis every view shares: the last instant anything happens. */
export function timelineEnd(result: ScheduleResult): number {
  const lastEnd = result.gantt.reduce((m, s) => Math.max(m, s.end), 0)
  return Math.max(result.makespan, lastEnd)
}

/** Burst time a process still needs at `time`, derived from the CPU time it has received so far. */
export function remainingAt(result: ScheduleResult, pid: string, time: number): number {
  const r = result.results.find((x) => x.pid === pid)
  if (!r) return 0
  let executed = 0
  for (const s of result.gantt) {
    if (s.pid !== pid || s.start >= time) continue
    executed += Math.min(s.end, time) - s.start
  }
  return Math.max(0, r.burst - executed)
}

export function boundaries(gantt: GanttSegment[]): number[] {
  const set = new Set<number>()
  for (const s of gantt) {
    set.add(s.start)
    set.add(s.end)
  }
  return [...set].sort((a, b) => a - b)
}

export type ProcessPhase = 'incoming' | 'ready' | 'running' | 'terminated'

export function phaseAt(result: ScheduleResult, pid: string, time: number, runningPid: string | null): ProcessPhase {
  const r = result.results.find((x) => x.pid === pid)
  if (!r) return 'incoming'
  if (time >= r.completion && r.completion > 0) return 'terminated'
  if (pid === runningPid) return 'running'
  if (time >= r.arrival) return 'ready'
  return 'incoming'
}

export function completedCountAt(result: ScheduleResult, time: number) {
  let n = 0
  for (const r of result.results) if (time >= r.completion) n++
  return n
}
