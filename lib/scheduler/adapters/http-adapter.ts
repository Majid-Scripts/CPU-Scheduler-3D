import type { ScheduleRequest, ScheduleResult, SchedulerBackend } from '../types'

/**
 * Connects the UI to the real Backend.cpp engine through the Python integration layer.
 * The bridge must accept a POST of `ScheduleRequest` JSON and respond with `ScheduleResult` JSON.
 */
export function createHttpAdapter(endpoint: string): SchedulerBackend {
  return {
    id: 'native',
    label: 'Backend.cpp',
    async run(request: ScheduleRequest): Promise<ScheduleResult> {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      if (!response.ok) {
        throw new Error(`Scheduler backend responded with ${response.status}`)
      }
      return (await response.json()) as ScheduleResult
    },
  }
}
