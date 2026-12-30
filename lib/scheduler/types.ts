export type Algorithm = 'FCFS' | 'SJF' | 'SRTF' | 'RR'

export const ALGORITHMS: Algorithm[] = ['FCFS', 'SJF', 'SRTF', 'RR']

export const ALGORITHM_INFO: Record<
  Algorithm,
  { code: string; name: string; mode: 'Non-preemptive' | 'Preemptive' }
> = {
  FCFS: { code: 'FCFS', name: 'First Come First Serve', mode: 'Non-preemptive' },
  SJF: { code: 'SJF', name: 'Shortest Job First', mode: 'Non-preemptive' },
  SRTF: { code: 'SRTF', name: 'Shortest Remaining Time', mode: 'Preemptive' },
  RR: { code: 'RR', name: 'Round Robin', mode: 'Preemptive' },
}

export const MAX_PROCESSES = 100
export const IDLE = 'IDLE'

export interface ProcessInput {
  pid: string
  arrival: number
  burst: number
}

export interface ScheduleRequest {
  algorithm: Algorithm
  quantum?: number
  processes: ProcessInput[]
}

export interface GanttSegment {
  pid: string
  start: number
  end: number
}

export interface ProcessResult {
  pid: string
  arrival: number
  burst: number
  completion: number
  turnaround: number
  waiting: number
}

/** Mirrors the output contract produced by the C++17 Backend.cpp engine. */
export interface ScheduleResult {
  algorithm: Algorithm
  quantum?: number
  gantt: GanttSegment[]
  results: ProcessResult[]
  avgWaiting: number
  avgTurnaround: number
  makespan: number
}

export interface SchedulerBackend {
  id: 'preview' | 'native'
  label: string
  run(request: ScheduleRequest): Promise<ScheduleResult>
}
