'use client'

import { Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePlayback, usePlaybackStore } from '@/lib/playback-store'
import { remainingAt, runningPidAt } from '@/lib/scheduler/timeline'
import { ALGORITHM_INFO, type Algorithm, type ScheduleResult, type SchedulerBackend } from '@/lib/scheduler/types'

export function AppHeader({
  backend,
  algorithm,
  result,
}: {
  backend: SchedulerBackend
  algorithm: Algorithm
  result: ScheduleResult | undefined
}) {
  const store = usePlaybackStore()
  const time = usePlayback((s) => Math.floor(s.time))
  const playing = usePlayback((s) => s.playing)
  const done = usePlayback((s) => s.duration > 0 && s.time >= s.duration)
  const exactTime = usePlayback((s) => s.time)
  const duration = usePlayback((s) => s.duration)
  const running = result && !done ? runningPidAt(result.gantt, exactTime) : null
  const remaining = result && running ? remainingAt(result, running, exactTime) : null
  const info = ALGORITHM_INFO[algorithm]
  const native = backend.id === 'native'

  const status = !result ? 'Waiting' : done ? 'Completed' : playing ? 'Running' : 'Paused'

  return (
    <header className="glass float flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3">
      <div className="flex items-center gap-3">
        <div
          className="flex size-9 items-center justify-center rounded-xl bg-primary font-mono text-base font-bold text-primary-foreground shadow-[0_8px_20px_-8px_var(--primary)]"
          aria-hidden="true"
        >
          {'λ'}
        </div>
        <div className="leading-tight">
          <h1 className="text-[15px] font-bold tracking-tight">CPU Scheduler Visualizer</h1>
          <p className="text-xs text-muted-foreground">Live process scheduling simulation</p>
        </div>
      </div>

      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Stat label="Algorithm" value={info.code} sub={info.mode} />
        <Stat
          label="Simulation"
          value={
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  'size-2 rounded-full',
                  status === 'Running' && 'bg-primary shadow-[0_0_10px_var(--primary)] motion-safe:animate-pulse',
                  status === 'Paused' && 'bg-amber',
                  (status === 'Completed' || status === 'Waiting') && 'bg-muted-foreground',
                )}
                aria-hidden="true"
              />
              {status}
            </span>
          }
        />
        <Stat
          label="Clock"
          value={
            <span className="font-mono tabular-nums">
              {result ? `${Math.min(time, duration)} / ${duration}` : '—'}
              <span className="ml-1 text-xs text-muted-foreground">ms</span>
            </span>
          }
        />
        <Stat
          label="On CPU"
          value={<span className="font-mono">{running ?? 'Idle'}</span>}
          sub={remaining !== null ? `${remaining.toFixed(1)} ms left` : undefined}
        />
        <div
          className="hidden items-center gap-2 rounded-full border border-hairline bg-well px-3 py-1 font-mono text-[11px] md:flex"
          title={
            native
              ? 'Connected to the C++17 Backend.cpp engine'
              : 'Prototype adapter. Set NEXT_PUBLIC_SCHEDULER_ENDPOINT to connect Backend.cpp via the Python bridge.'
          }
        >
          <span className={cn('size-1.5 rounded-full', native ? 'bg-primary' : 'bg-amber')} aria-hidden="true" />
          <span className="text-muted-foreground">Engine</span>
          <span className={native ? 'text-primary' : 'text-amber'}>{backend.label}</span>
        </div>
        <button
          type="button"
          onClick={() => (playing ? store.pause() : store.play())}
          disabled={!result}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-hairline bg-secondary px-3.5 text-sm font-semibold transition-colors hover:border-primary/50 hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40"
        >
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {playing ? 'Pause' : 'Resume'}
        </button>
      </dl>
    </header>
  )
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">{label}</dt>
      <dd className="flex items-baseline gap-2 text-sm font-semibold">
        {value}
        {sub && <span className="text-[11px] font-normal text-muted-foreground">{sub}</span>}
      </dd>
    </div>
  )
}
