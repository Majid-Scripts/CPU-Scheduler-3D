'use client'

import dynamic from 'next/dynamic'
import { Loader2, PlugZap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { useDebouncedValue, useReducedMotion } from '@/hooks/use-motion'
import { PlaybackContext, PlaybackStore } from '@/lib/playback-store'
import { BackendUnavailableError } from '@/lib/scheduler/adapters/preview-adapter'
import { schedulerBackend } from '@/lib/scheduler/backend'
import { SAMPLE_PROCESSES, randomProcesses, toProcessInputs, type EditableProcess } from '@/lib/scheduler/sample-data'
import { timelineEnd } from '@/lib/scheduler/timeline'
import { ALGORITHMS, type Algorithm, type ProcessInput, type ScheduleResult } from '@/lib/scheduler/types'
import { ControlPanel } from '@/components/control/control-panel'
import { ResultsPanel } from '@/components/results/results-panel'
import { AppHeader } from '@/components/shell/app-header'
import { GanttDock } from '@/components/timeline/gantt-dock'
import { SceneBoundary } from '@/components/scene/scene-boundary'

const BoardScene = dynamic(() => import('@/components/scene/board-scene'), { ssr: false })

type Key = readonly [string, Algorithm, number, string]

const runOne = ([, algorithm, quantum, json]: Key) =>
  schedulerBackend.run({ algorithm, quantum: algorithm === 'RR' ? quantum : undefined, processes: JSON.parse(json) })

const runAll = ([, , quantum, json]: Key): Promise<ScheduleResult[]> =>
  Promise.all(ALGORITHMS.map((algorithm) => runOne(['run', algorithm, quantum, json])))

const swrOptions = { keepPreviousData: true, revalidateOnFocus: false, shouldRetryOnError: false }

export function Simulator() {
  const [store] = useState(() => new PlaybackStore())
  const reduced = useReducedMotion()
  const [algorithm, setAlgorithm] = useState<Algorithm>('RR')
  const [quantum, setQuantum] = useState(2)
  const [processes, setProcesses] = useState<EditableProcess[]>(SAMPLE_PROCESSES)

  const parsedInputs = useMemo(() => toProcessInputs(processes), [processes])
  const inputs = useDebouncedValue<ProcessInput[] | null>(parsedInputs, 300)
  const debouncedQuantum = useDebouncedValue(quantum, 200)
  const json = inputs ? JSON.stringify(inputs) : null

  const single = useSWR(json ? (['run', algorithm, debouncedQuantum, json] as const) : null, runOne, swrOptions)
  const comparison = useSWR(json ? (['compare', algorithm, debouncedQuantum, json] as const) : null, runAll, swrOptions)

  const error = single.error as Error | undefined
  const result = error || !json ? undefined : single.data

  useEffect(() => {
    store.load(result ? timelineEnd(result) : 0, !!result && !reduced)
  }, [result, store, reduced])

  useEffect(() => () => store.dispose(), [store])

  return (
    <PlaybackContext.Provider value={store}>
      <div className="fixed inset-0" aria-hidden="true">
        <SceneBoundary>
          <BoardScene result={result} store={store} reduced={reduced} />
        </SceneBoundary>
      </div>

      <div className="relative flex min-h-dvh flex-col gap-4 p-4">
        <AppHeader backend={schedulerBackend} algorithm={algorithm} result={result} />

        <main className="flex flex-col gap-4 min-[1080px]:grid min-[1080px]:h-[calc(100dvh-106px)] min-[1080px]:min-h-[640px] min-[1080px]:grid-cols-[300px_minmax(0,1fr)_320px]">
          <ControlPanel
            algorithm={algorithm}
            onAlgorithmChange={setAlgorithm}
            quantum={quantum}
            onQuantumChange={setQuantum}
            processes={processes}
            onProcessesChange={setProcesses}
          />

          <div className="flex min-h-0 flex-col gap-4">
            <StageLegend />
            <div className="flex min-h-80 flex-1 items-center justify-center min-[1080px]:min-h-0">
              {error ? (
                <div role="status" className="glass flex max-w-sm flex-col items-center gap-3 px-6 py-5 text-center">
                  <PlugZap className="size-5 text-amber" aria-hidden="true" />
                  <p className="text-sm font-semibold">
                    {error instanceof BackendUnavailableError ? 'Backend.cpp not connected' : 'Scheduler error'}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{error.message}</p>
                  <button
                    type="button"
                    onClick={() => setProcesses(randomProcesses())}
                    className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
                  >
                    Load a sample dataset
                  </button>
                </div>
              ) : (
                single.isLoading && (
                  <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Computing schedule" />
                )
              )}
            </div>
            <GanttDock result={result} />
          </div>

          <ResultsPanel result={result} comparison={comparison.error ? undefined : comparison.data} algorithm={algorithm} />
        </main>

        <p className="text-center text-[11px] text-muted-foreground">
          Move your pointer to look around the board · click the Gantt chart to scrub
        </p>
      </div>
    </PlaybackContext.Provider>
  )
}

function StageLegend() {
  return (
    <ul className="glass mx-auto flex flex-wrap justify-center gap-x-4 gap-y-1 rounded-full px-4 py-1.5 text-[11px] text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
        Ready queue
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-amber" aria-hidden="true" />
        CPU core
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-muted-foreground" aria-hidden="true" />
        Terminated
      </li>
    </ul>
  )
}
