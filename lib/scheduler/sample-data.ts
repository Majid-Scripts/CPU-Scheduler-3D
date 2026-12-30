import { SAMPLE_DATASETS } from './adapters/preview-adapter'
import type { ProcessInput } from './types'

export interface EditableProcess {
  pid: string
  arrival: string
  burst: string
}

const toEditable = (processes: ProcessInput[]): EditableProcess[] =>
  processes.map((p) => ({ pid: p.pid, arrival: String(p.arrival), burst: String(p.burst) }))

export const SAMPLE_PROCESSES: EditableProcess[] = toEditable(SAMPLE_DATASETS[0].processes)

/** Picks a different sample dataset; the prototype only has outputs for these sets. */
export function randomProcesses(current?: EditableProcess[]): EditableProcess[] {
  const currentSig = current?.map((p) => `${p.pid}${p.arrival}${p.burst}`).join()
  const options = SAMPLE_DATASETS.filter(
    (d) => d.processes.map((p) => `${p.pid}${p.arrival}${p.burst}`).join() !== currentSig,
  )
  const pick = options[Math.floor(Math.random() * options.length)] ?? SAMPLE_DATASETS[0]
  return toEditable(pick.processes)
}

export function nextPid(processes: EditableProcess[]) {
  const max = processes.reduce((m, p) => Math.max(m, Number(p.pid.slice(1)) || 0), 0)
  return `P${max + 1}`
}

export type FieldError = { arrival?: string; burst?: string }

export function validateProcess(p: EditableProcess): FieldError {
  const errors: FieldError = {}
  const a = Number(p.arrival)
  const b = Number(p.burst)
  if (p.arrival.trim() === '' || !Number.isInteger(a) || a < 0 || a > 999) errors.arrival = 'Arrival must be an integer 0–999'
  if (p.burst.trim() === '' || !Number.isInteger(b) || b < 1 || b > 999) errors.burst = 'Burst must be an integer 1–999'
  return errors
}

export function toProcessInputs(processes: EditableProcess[]): ProcessInput[] | null {
  if (processes.length === 0) return null
  for (const p of processes) {
    const e = validateProcess(p)
    if (e.arrival || e.burst) return null
  }
  return processes.map((p) => ({ pid: p.pid, arrival: Number(p.arrival), burst: Number(p.burst) }))
}
