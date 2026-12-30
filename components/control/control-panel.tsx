'use client'

import { AlertTriangle, Play, Plus, Shuffle, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePlaybackStore } from '@/lib/playback-store'
import { processColor } from '@/lib/process-colors'
import { nextPid, randomProcesses, validateProcess, type EditableProcess } from '@/lib/scheduler/sample-data'
import { ALGORITHMS, ALGORITHM_INFO, MAX_PROCESSES, type Algorithm } from '@/lib/scheduler/types'

const MAX_QUANTUM = 8

export function ControlPanel({
  algorithm,
  onAlgorithmChange,
  quantum,
  onQuantumChange,
  processes,
  onProcessesChange,
}: {
  algorithm: Algorithm
  onAlgorithmChange: (a: Algorithm) => void
  quantum: number
  onQuantumChange: (q: number) => void
  processes: EditableProcess[]
  onProcessesChange: (p: EditableProcess[]) => void
}) {
  const store = usePlaybackStore()
  const errors = processes.map(validateProcess)
  const firstError = errors.find((e) => e.arrival || e.burst)
  const full = processes.length >= MAX_PROCESSES
  const isRR = algorithm === 'RR'

  const update = (index: number, field: 'arrival' | 'burst', value: string) => {
    if (!/^\d{0,3}$/.test(value)) return
    onProcessesChange(processes.map((p, i) => (i === index ? { ...p, [field]: value } : p)))
  }

  const add = () => {
    if (full) return
    const lastArrival = Number(processes[processes.length - 1]?.arrival) || 0
    onProcessesChange([...processes, { pid: nextPid(processes), arrival: String(lastArrival + 1), burst: '3' }])
  }

  return (
    <aside
      aria-label="Scheduler controls"
      className="glass float float-d1 flex min-h-0 flex-col gap-4 p-4 min-[1080px]:overflow-hidden"
    >
      <section aria-labelledby="algo-heading" className="flex flex-col gap-2.5">
        <h2 id="algo-heading" className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Algorithm
        </h2>
        <div className="flex flex-col gap-1.5">
          {ALGORITHMS.map((a) => {
            const info = ALGORITHM_INFO[a]
            const active = a === algorithm
            return (
              <button
                key={a}
                type="button"
                aria-pressed={active}
                onClick={() => onAlgorithmChange(a)}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                  active
                    ? 'border-primary/50 bg-primary/10 shadow-[0_0_0_1px_rgb(63_184_175/0.15)_inset]'
                    : 'border-hairline bg-secondary hover:border-primary/30',
                )}
              >
                <span className={cn('w-11 font-mono text-[13px] font-bold', active ? 'text-primary' : 'text-foreground')}>
                  {info.code}
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-[13px]">{info.name}</span>
                  <span className="text-[11px] text-muted-foreground">{info.mode}</span>
                </span>
              </button>
            )
          })}
        </div>

        <div
          className={cn(
            'flex flex-col gap-2 rounded-xl border border-hairline bg-well px-3 py-2.5 transition-opacity',
            !isRR && 'opacity-45',
          )}
        >
          <div className="flex items-center justify-between">
            <label htmlFor="quantum" className="text-xs text-muted-foreground">
              Time quantum <span className="font-mono">(RR)</span>
            </label>
            <span className="font-mono text-xs font-semibold text-amber tabular-nums">{quantum} ms</span>
          </div>
          <input
            id="quantum"
            type="range"
            min={1}
            max={MAX_QUANTUM}
            value={quantum}
            disabled={!isRR}
            onChange={(e) => onQuantumChange(Number(e.target.value))}
            className="h-1 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed"
          />
        </div>
      </section>

      <section aria-labelledby="proc-heading" className="flex min-h-0 flex-1 flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 id="proc-heading" className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Processes
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground" aria-live="polite">
            <span className={full ? 'text-amber' : 'text-foreground'}>{processes.length}</span>/{MAX_PROCESSES}
          </span>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto rounded-xl border border-hairline bg-well">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-panel-strong backdrop-blur">
              <tr className="text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  PID
                </th>
                <th scope="col" className="px-1 py-2 text-left font-semibold">
                  Arrival
                </th>
                <th scope="col" className="px-1 py-2 text-left font-semibold">
                  Burst
                </th>
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {processes.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-xs text-muted-foreground">
                    No processes yet.
                  </td>
                </tr>
              )}
              {processes.map((p, i) => (
                <tr key={p.pid} className="border-t border-hairline">
                  <td className="px-3 py-1.5">
                    <span className="flex items-center gap-2 font-mono font-semibold">
                      <span
                        className="size-2.5 rounded-[3px]"
                        style={{ background: processColor(p.pid), boxShadow: `0 0 8px ${processColor(p.pid)}66` }}
                        aria-hidden="true"
                      />
                      {p.pid}
                    </span>
                  </td>
                  <td className="px-1 py-1.5">
                    <CellInput
                      label={`Arrival time for ${p.pid}`}
                      value={p.arrival}
                      invalid={!!errors[i].arrival}
                      onChange={(v) => update(i, 'arrival', v)}
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <CellInput
                      label={`Burst time for ${p.pid}`}
                      value={p.burst}
                      invalid={!!errors[i].burst}
                      onChange={(v) => update(i, 'burst', v)}
                    />
                  </td>
                  <td className="py-1.5 pr-2 text-right">
                    <button
                      type="button"
                      aria-label={`Remove ${p.pid}`}
                      onClick={() => onProcessesChange(processes.filter((_, j) => j !== i))}
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {firstError && (
          <p role="alert" className="flex items-center gap-2 text-[11px] text-destructive">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            {firstError.arrival ?? firstError.burst}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton onClick={add} disabled={full} icon={Plus}>
            Add process
          </SecondaryButton>
          <SecondaryButton onClick={() => onProcessesChange(randomProcesses(processes))} icon={Shuffle}>
            Randomize
          </SecondaryButton>
        </div>
        <button
          type="button"
          onClick={() => {
            store.restart()
            store.play()
          }}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-[0_10px_24px_-10px_var(--primary)] transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Play className="size-4" aria-hidden="true" />
          Run simulation
        </button>
      </section>
    </aside>
  )
}

function SecondaryButton({
  children,
  icon: Icon,
  ...props
}: React.ComponentProps<'button'> & { icon: React.ComponentType<{ className?: string }> }) {
  return (
    <button
      type="button"
      {...props}
      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-secondary text-xs font-semibold transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {children}
    </button>
  )
}

function CellInput({
  label,
  value,
  invalid,
  onChange,
}: {
  label: string
  value: string
  invalid: boolean
  onChange: (v: string) => void
}) {
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      aria-invalid={invalid}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-7 w-16 rounded-lg border bg-background/60 px-2 font-mono text-[13px] transition-colors focus:outline-none',
        invalid ? 'border-destructive/60 text-destructive' : 'border-hairline focus:border-primary/60',
      )}
    />
  )
}
