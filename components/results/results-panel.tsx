'use client'

import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { useCountUp } from '@/hooks/use-motion'
import { usePlayback } from '@/lib/playback-store'
import { processColor } from '@/lib/process-colors'
import { fmt, summarize } from '@/lib/scheduler/metrics'
import { ALGORITHM_INFO, type Algorithm, type ScheduleResult } from '@/lib/scheduler/types'

export function ResultsPanel({
  result,
  comparison,
  algorithm,
}: {
  result: ScheduleResult | undefined
  comparison: ScheduleResult[] | undefined
  algorithm: Algorithm
}) {
  const summary = useMemo(() => (result ? summarize(result) : null), [result])
  const time = usePlayback((s) => s.time)

  return (
    <aside
      aria-label="Scheduling results"
      className="glass float float-d2 flex min-h-0 flex-col gap-4 p-4 min-[1080px]:overflow-y-auto thin-scroll"
    >
      <section aria-labelledby="metrics-heading" className="flex flex-col gap-2.5">
        <h2 id="metrics-heading" className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Metrics
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <Metric label="Avg waiting" value={result?.avgWaiting} unit="ms" />
          <Metric label="Avg turnaround" value={result?.avgTurnaround} unit="ms" />
          <Metric label="Avg response" value={summary?.avgResponse} unit="ms" />
          <Metric label="CPU utilization" value={summary?.utilization} unit="%" />
        </div>
      </section>

      <section aria-labelledby="per-heading" className="flex flex-col gap-2.5">
        <h2 id="per-heading" className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Per process
        </h2>
        <div className="thin-scroll max-h-64 overflow-y-auto rounded-xl border border-hairline bg-well">
          <table className="w-full font-mono text-xs tabular-nums">
            <thead className="sticky top-0 bg-panel-strong backdrop-blur">
              <tr className="font-sans text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                {['PID', 'CT', 'TAT', 'WT', 'RT'].map((h, i) => (
                  <th key={h} scope="col" className={cn('px-2.5 py-2 font-semibold', i === 0 ? 'text-left' : 'text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summary?.rows.map((r) => {
                const finished = r.completion <= time
                return (
                  <tr key={r.pid} className={cn('border-t border-hairline transition-opacity', !finished && 'opacity-45')}>
                    <th scope="row" className="px-2.5 py-1.5 text-left font-semibold">
                      <span className="flex items-center gap-2">
                        <span className="size-2 rounded-[3px]" style={{ background: processColor(r.pid) }} aria-hidden="true" />
                        {r.pid}
                      </span>
                    </th>
                    <td className="px-2.5 py-1.5 text-right">{r.completion}</td>
                    <td className="px-2.5 py-1.5 text-right">{r.turnaround}</td>
                    <td className="px-2.5 py-1.5 text-right">{r.waiting}</td>
                    <td className="px-2.5 py-1.5 text-right">{r.response}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!summary && <p className="px-3 py-6 text-center text-xs text-muted-foreground">No results yet.</p>}
        </div>
      </section>

      <section aria-labelledby="rank-heading" className="flex flex-col gap-2.5">
        <h2 id="rank-heading" className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Avg waiting by algorithm
        </h2>
        <Ranking comparison={comparison} algorithm={algorithm} />
      </section>
    </aside>
  )
}

function Metric({ label, value, unit }: { label: string; value: number | undefined; unit: string }) {
  const animated = useCountUp(value ?? 0)
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-hairline bg-well px-3 py-2.5">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className="font-mono text-xl font-semibold tabular-nums">
        {value === undefined ? '—' : unit === '%' ? Math.round(animated) : animated.toFixed(2)}
        <span className="ml-1 text-[11px] font-normal text-muted-foreground">{unit}</span>
      </span>
    </div>
  )
}

function Ranking({ comparison, algorithm }: { comparison: ScheduleResult[] | undefined; algorithm: Algorithm }) {
  if (!comparison?.length) return <p className="text-xs text-muted-foreground">Comparison unavailable.</p>
  const max = Math.max(...comparison.map((r) => r.avgWaiting), 0.001)
  const best = comparison.reduce((a, b) => (b.avgWaiting < a.avgWaiting ? b : a))
  return (
    <ul className="flex flex-col gap-2">
      {comparison.map((r) => {
        const active = r.algorithm === algorithm
        return (
          <li key={r.algorithm} className="grid grid-cols-[44px_1fr_44px] items-center gap-2.5 text-xs">
            <span className={cn('font-mono font-bold', active ? 'text-primary' : 'text-foreground')}>
              {ALGORITHM_INFO[r.algorithm]?.code ?? String(r.algorithm).toUpperCase()}
            </span>
            <span className="h-2 overflow-hidden rounded-full bg-muted">
              <span
                className={cn('block h-full rounded-full transition-[width] duration-700', active ? 'bg-primary' : 'bg-muted-foreground/50')}
                style={{ width: `${(r.avgWaiting / max) * 100}%` }}
              />
            </span>
            <span className={cn('text-right font-mono tabular-nums', r === best ? 'text-amber' : 'text-muted-foreground')}>
              {fmt(r.avgWaiting)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
