// The only module that calls fetch. These types mirror backend/app/schemas.py.

export interface WorkItem {
  id: string
  title: string
  completed: boolean
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type Subtask = WorkItem

export interface Task extends WorkItem {
  subtasks: Subtask[]
}

export interface Briefing {
  date: string
  quote: string
  focus_tip: string
  message: string
}

export interface StandupOut {
  standup: string
}

export interface InsightsOut {
  insights: string
}

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.'
}

async function describeFailure(response: Response): Promise<string> {
  if (response.status === 502) return 'The AI service is unavailable. Try again in a moment.'
  if (response.status === 422) return 'The server rejected that input. Check it and try again.'
  const body: unknown = await response.json().catch(() => null)
  if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') {
    return body.detail
  }
  return `The server returned an error (${response.status}). Try again.`
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    })
  } catch {
    throw new ApiError(0, `Can't reach the DailyPulse server at ${API_URL}. Check that it's running.`)
  }
  if (!response.ok) throw new ApiError(response.status, await describeFailure(response))
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

const taskPath = (taskId: string) => `/tasks/${encodeURIComponent(taskId)}`

export const api = {
  getBriefing: () => request<Briefing>('/briefing'),
  listTasks: () => request<Task[]>('/tasks'),
  createTask: (title: string) =>
    request<Task>('/tasks', { method: 'POST', body: JSON.stringify({ title }) }),
  completeTask: (taskId: string) => request<Task>(`${taskPath(taskId)}/complete`, { method: 'PUT' }),
  setSubtaskCompleted: (taskId: string, subtaskId: string, completed: boolean) =>
    request<Task>(`${taskPath(taskId)}/subtasks/${encodeURIComponent(subtaskId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    }),
  deleteTask: (taskId: string) => request<void>(taskPath(taskId), { method: 'DELETE' }),
  getStandup: () => request<StandupOut>('/standup'),
  getInsights: () => request<InsightsOut>('/insights'),
}
