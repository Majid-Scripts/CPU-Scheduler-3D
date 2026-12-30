import { createHttpAdapter } from './adapters/http-adapter'
import { previewAdapter } from './adapters/preview-adapter'
import type { SchedulerBackend } from './types'

const endpoint = process.env.NEXT_PUBLIC_SCHEDULER_ENDPOINT

export const schedulerBackend: SchedulerBackend = endpoint ? createHttpAdapter(endpoint) : previewAdapter
