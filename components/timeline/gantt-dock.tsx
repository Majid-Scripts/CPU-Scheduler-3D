
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { usePlayback, usePlaybackStore } from '@/lib/playback-store'
import { processColor } from '@/lib/process-colors'
import { normalizeGantt, timelineEnd } from '@/lib/scheduler/timeline'
import { IDLE, type GanttSegment, type ScheduleResult } from '@/lib/scheduler/types'

const MIN_PX_PER_UNIT = 14
const MIN_BLOCK_PX = 28
const MAX_PX_PER_UNIT = 120
const TICK_MIN_PX = 48
const TICK_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]

const pctOf = (t: number, total: number) =>
  total > 0 ? (t / total) * 100 : 0

const fmtTime = (t: number) =>
  Number.isInteger(t) ? `${t}` : t.toFixed(1)

function buildTicks(total: number, pxPerUnit: number) {
  if (total <= 0) return []

  const step =
    TICK_STEPS.find((s) => s * pxPerUnit >= TICK_MIN_PX) ??
    TICK_STEPS[TICK_STEPS.length - 1]

  const ticks: number[] = []

  for (let t = 0; t <= total; t += step) {
    ticks.push(t)
  }

  const last = ticks[ticks.length - 1]

  if (last !== total) {
    if ((total - last) * pxPerUnit < TICK_MIN_PX && ticks.length > 1) {
      ticks.pop()
    }
    ticks.push(total)
  }

  return ticks
}

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width)
    })

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return [ref, width] as const
}

export function GanttDock({
  result,
}: {
  result: ScheduleResult | undefined
}) {
  const store = usePlaybackStore()

  const segments = useMemo(
    () => (result ? normalizeGantt(result.gantt) : []),
    [result],
  )

  const total = result ? timelineEnd(result) : 0

  const time = usePlayback((s) => s.time)
  const done = total > 0 && time >= total

  const liveIndex = done
    ? -1
    : segments.findIndex(
        (g) => time >= g.start && time < g.end,
      )

  const live = liveIndex >= 0 ? segments[liveIndex] : undefined

  const sectionRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const [trackRef, trackWidth] = useElementWidth<HTMLDivElement>()

  const minPxPerUnit = useMemo(() => {
    const shortest = segments.reduce(
      (m, g) => Math.min(m, g.end - g.start),
      Infinity,
    )

    if (!Number.isFinite(shortest) || shortest <= 0) {
      return MIN_PX_PER_UNIT
    }

    return Math.min(
      MAX_PX_PER_UNIT,
      Math.max(MIN_PX_PER_UNIT, MIN_BLOCK_PX / shortest),
    )
  }, [segments])

  const pxPerUnit =
    total > 0 && trackWidth > 0
      ? trackWidth / total
      : minPxPerUnit

  const ticks = useMemo(
    () => buildTicks(total, pxPerUnit),
    [total, pxPerUnit],
  )

  const [hover, setHover] = useState<{
    seg: GanttSegment
    x: number
    y: number
  } | null>(null)

  const scrubbing = useRef(false)

  // Keep the playback position visible during simulation.
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || !total) return

    const unsubscribe = store.subscribe(() => {
      const { time: currentTime, playing } = store.snapshot

      if (!playing && currentTime !== 0) return

      const overflow = scroller.scrollWidth - scroller.clientWidth
      if (overflow <= 0) return

      const x = (currentTime / total) * (scroller.scrollWidth - 8)
      const left = scroller.scrollLeft

      if (
        x < left + 16 ||
        x > left + scroller.clientWidth - 32
      ) {
        scroller.scrollLeft = Math.max(
          0,
          x - scroller.clientWidth * 0.3,
        )
      }
    })

    return unsubscribe
  }, [store, total])

  const seekFromPointer = (
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect()

    if (!total || rect.width <= 0) return

    const position = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / rect.width),
    )

    store.seek(position * total)
  }

  const seekFromKey = (e: React.KeyboardEvent) => {
    const delta =
      e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowLeft'
          ? -1
          : 0

    if (e.key === 'Home') {
      store.seek(0)
    } else if (e.key === 'End') {
      store.seek(total)
    } else if (delta) {
      store.seek(
        Math.max(
          0,
          Math.min(total, Math.round(store.snapshot.time) + delta),
        ),
      )
    } else {
      return
    }

    e.preventDefault()
  }

  const showTooltip = (
    seg: GanttSegment,
    el: HTMLElement,
  ) => {
    const section = sectionRef.current
    if (!section) return

    const sectionRect = section.getBoundingClientRect()
    const rect = el.getBoundingClientRect()

    const x = Math.min(
      Math.max(
        rect.left + rect.width / 2 - sectionRect.left,
        76,
      ),
      sectionRect.width - 76,
    )

    setHover({
      seg,
      x,
      y: rect.top - sectionRect.top,
    })
  }

  const liveText = done
    ? 'Simulation completed'
    : live
      ? live.pid === IDLE
        ? 'CPU idle'
        : `${live.pid} executing`
      : 'Ready'

  const uniqueProcesses = result?.results.slice(0, 12) ?? []

  return (
    <section
      ref={sectionRef}
      aria-labelledby="gantt-heading"
      className="glass relative flex flex-col gap-4 px-5 py-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-md border border-hairline bg-well">
            <span className="font-mono text-sm text-primary">T</span>
          </div>

          <div className="flex flex-col gap-0.5">
            <h2
              id="gantt-heading"
              className="text-xs font-semibold tracking-[0.12em] text-foreground uppercase"
            >
              CPU Execution Timeline
            </h2>

            <span className="text-[10px] tracking-wide text-muted-foreground">
              PROCESS SCHEDULING · TIME DISTRIBUTION
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-md border border-hairline bg-well px-2.5 py-1.5">
            <span
              className={cn(
                'size-1.5 rounded-full',
                done ? 'bg-muted-foreground' : live ? 'bg-primary' : 'bg-muted-foreground',
              )}
            />

            <span className="font-mono text-[10px] text-muted-foreground">
              {liveText}
            </span>
          </div>

          <div className="hidden font-mono text-[10px] text-muted-foreground sm:block">
            {total > 0 ? `${fmtTime(total)} ms TOTAL` : 'NO DATA'}
          </div>
        </div>
      </div>

      {/* Process legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-hairline py-2.5">
        {uniqueProcesses.map((r) => (
          <div
            key={r.pid}
            className="flex items-center gap-2"
          >
            <span
              className="size-2 rounded-[2px]"
              style={{ background: processColor(r.pid) }}
              aria-hidden="true"
            />

            <span className="font-mono text-[10px] text-muted-foreground">
              {r.pid}
            </span>
          </div>
        ))}

        <div className="flex items-center gap-2">
          <span className="size-2 rounded-[2px] border border-dashed border-muted-foreground/60" />

          <span className="font-mono text-[10px] text-muted-foreground">
            IDLE
          </span>
        </div>
      </div>

      {/* Timeline */}
      <div
        ref={scrollRef}
        className="thin-scroll -mx-1 overflow-x-auto overflow-y-hidden px-1 pb-2"
      >
        <div
          ref={trackRef}
          className="relative flex flex-col"
          style={{
            width: result
              ? `max(100%, ${total * minPxPerUnit}px)`
              : '100%',
          }}
        >
          {/* Execution lane */}
          <div
            role="slider"
            tabIndex={result ? 0 : -1}
            aria-label="Simulation time"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={Math.min(total, Math.round(time))}
            aria-valuetext={`${fmtTime(time)} of ${total} ms${liveText ? `, ${liveText}` : ''}`}
            onKeyDown={seekFromKey}
            onPointerDown={(e) => {
              if (!total) return

              scrubbing.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
              seekFromPointer(e)
            }}
            onPointerMove={(e) => {
              if (scrubbing.current) {
                seekFromPointer(e)
              }
            }}
            onPointerUp={() => {
              scrubbing.current = false
            }}
            onPointerCancel={() => {
              scrubbing.current = false
            }}
            className="relative h-[54px] cursor-pointer touch-pan-x rounded-sm border border-hairline bg-well focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            {/* Vertical time divisions */}
            {ticks.map((tick) => (
              <div
                key={`grid-${tick}`}
                className="pointer-events-none absolute top-0 bottom-0 z-0 w-px bg-foreground/[0.055]"
                style={{ left: `${pctOf(tick, total)}%` }}
                aria-hidden="true"
              />
            ))}

            {/* Process execution blocks */}
            {segments.map((g, i) => {
              const duration = g.end - g.start
              const idle = g.pid === IDLE
              const widthPx = duration * pxPerUnit

              return (
                <div
                  key={`${g.pid}-${g.start}`}
                  className="absolute top-2 bottom-2 z-[1] px-px"
                  style={{
                    left: `${pctOf(g.start, total)}%`,
                    width: `${pctOf(duration, total)}%`,
                  }}
                  onPointerEnter={(e) => {
                    showTooltip(g, e.currentTarget)
                  }}
                  onPointerLeave={() => {
                    setHover((current) =>
                      current?.seg === g ? null : current,
                    )
                  }}
                >
                  <div
                    className={cn(
                      'seg gantt-block flex h-full w-full items-center justify-center overflow-hidden rounded-[3px] border border-white/10 font-mono font-semibold leading-none whitespace-nowrap',
                      widthPx < 32 ? 'text-[10px]' : 'text-[11px]',
                      idle && 'seg-idle',
                      i === liveIndex && !idle && 'gantt-block-active',
                    )}
                    style={
                      {
                        '--c': idle
                          ? 'transparent'
                          : processColor(g.pid),
                      } as React.CSSProperties
                    }
                  >
                    {!idle && widthPx >= 20 && (
                      <span className="truncate px-1">
                        {g.pid}
                      </span>
                    )}

                    {idle && widthPx >= 34 && (
                      <span className="text-[9px] font-medium tracking-wider text-muted-foreground">
                        IDLE
                      </span>
                    )}
                  </div>
                </div>
              )
            })}

            {/* Playback position */}
            {result && (
              <div
                className="pointer-events-none absolute inset-y-0 z-10 w-px bg-primary"
                style={{
                  left: `${pctOf(Math.min(time, total), total)}%`,
                }}
                aria-hidden="true"
              >
                <div className="absolute -left-[3px] top-0 size-[7px] rotate-45 border border-primary bg-background" />
                <div className="absolute -left-[3px] bottom-0 size-[7px] rotate-45 border border-primary bg-background" />
              </div>
            )}

            {!result && (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Run a simulation to generate the execution timeline.
              </div>
            )}
          </div>

          {/* Time ruler */}
          <div className="relative mt-2 h-5 border-t border-hairline font-mono text-[10px] text-muted-foreground">
            {ticks.map((tick, i) => (
              <div
                key={tick}
                className={cn(
                  'absolute top-0 flex flex-col items-center',
                  i === 0
                    ? 'translate-x-0'
                    : i === ticks.length - 1
                      ? '-translate-x-full'
                      : '-translate-x-1/2',
                )}
                style={{
                  left: `${pctOf(tick, total)}%`,
                }}
              >
                <span className="mb-1 h-1.5 w-px bg-muted-foreground/40" />
                <span>{fmtTime(tick)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
        <span className="text-[10px] tracking-wide text-muted-foreground">
          TIME UNIT: MILLISECONDS
        </span>

        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span className="text-muted-foreground">
            CURRENT TIME
          </span>

          <span className="font-semibold tabular-nums text-primary">
            {fmtTime(time)} ms
          </span>
        </div>
      </div>

      {/* Segment tooltip */}
      {hover && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-20 flex -translate-x-1/2 -translate-y-full flex-col gap-1 rounded-md border border-hairline bg-panel-strong px-3 py-2 font-mono text-[10px] shadow-xl backdrop-blur"
          style={{
            left: hover.x,
            top: hover.y - 8,
          }}
        >
          <span className="flex items-center gap-2 font-semibold text-foreground">
            <span
              className={cn(
                'size-2 rounded-[2px]',
                hover.seg.pid === IDLE && 'border border-dashed border-muted-foreground',
              )}
              style={
                hover.seg.pid === IDLE
                  ? undefined
                  : { background: processColor(hover.seg.pid) }
              }
            />

            {hover.seg.pid === IDLE
              ? 'CPU IDLE'
              : `${hover.seg.pid} EXECUTION`}
          </span>

          <span className="text-muted-foreground">
            START: {fmtTime(hover.seg.start)} ms
          </span>

          <span className="text-muted-foreground">
            END: {fmtTime(hover.seg.end)} ms
          </span>

          <span className="border-t border-hairline pt-1 font-semibold text-primary">
            DURATION: {fmtTime(hover.seg.end - hover.seg.start)} ms
          </span>
        </div>
      )}
    </section>
  )
}
