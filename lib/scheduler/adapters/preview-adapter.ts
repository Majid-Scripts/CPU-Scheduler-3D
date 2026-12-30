import fixtures from '../fixtures/sample-results.json'
import type { ProcessInput, ScheduleRequest, ScheduleResult, SchedulerBackend } from '../types'

/**
 * Prototype adapter: serves precomputed sample outputs in the Backend.cpp output contract.
 * It performs no scheduling itself — Backend.cpp (via the Python bridge) is the only engine.
 * Set NEXT_PUBLIC_SCHEDULER_ENDPOINT to route requests to the real backend.
 */
export class BackendUnavailableError extends Error {
  constructor() {
    super('No sample output exists for this input. Connect Backend.cpp to compute custom schedules.')
    this.name = 'BackendUnavailableError'
  }
}

interface Dataset {
  id: string
  processes: ProcessInput[]
  results: ScheduleResult[]
}

const datasets = fixtures.datasets as unknown as Dataset[]

const signature = (processes: ProcessInput[]) => processes.map((p) => `${p.pid}:${p.arrival}:${p.burst}`).join('|')

export const previewAdapter: SchedulerBackend = {
  id: 'preview',
  label: 'Sample data',
  async run({ algorithm, quantum, processes }: ScheduleRequest) {
    const sig = signature(processes)
    const dataset = datasets.find((d) => signature(d.processes) === sig)
    const match = dataset?.results.find((r) => r.algorithm === algorithm && (algorithm !== 'RR' || r.quantum === quantum))
    if (!match) throw new BackendUnavailableError()
    return structuredClone(match)
  },
}

export const SAMPLE_DATASETS = datasets.map((d) => ({ id: d.id, processes: d.processes }))
