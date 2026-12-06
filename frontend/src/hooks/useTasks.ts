import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, api, errorMessage, type Task } from '../api'

/** A task that has been typed but not saved yet. It is kept on screen until it saves or is discarded. */
export interface DraftTask {
  key: number
  title: string
  error: string | null
}

export type LoadStatus = 'loading' | 'error' | 'ready'

interface Override {
  completed: boolean
  seq: number
}

/** How long a just-completed task stays in place, so its check can finish drawing. */
const FINISH_HOLD_MS = 850

export function useTasks(onFinished: (task: Task, allDone: boolean) => void) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [loadError, setLoadError] = useState('')
  const [drafts, setDrafts] = useState<DraftTask[]>([])
  const [overrides, setOverrides] = useState<Record<string, Override>>({})
  const [finishing, setFinishing] = useState<ReadonlySet<string>>(new Set())

  const latest = useRef<Task[]>([])
  const queues = useRef(new Map<string, Promise<unknown>>())
  const counter = useRef(0)
  const finishedHandler = useRef(onFinished)
  useEffect(() => {
    finishedHandler.current = onFinished
  }, [onFinished])

  const commit = useCallback((change: (current: Task[]) => Task[]) => {
    latest.current = change(latest.current)
    setTasks(latest.current)
  }, [])

  const refresh = useCallback(async () => {
    const fresh = await api.listTasks()
    commit(() => fresh)
    setStatus('ready')
  }, [commit])

  const fetchFirst = useCallback(() => {
    refresh().catch((error: unknown) => {
      setLoadError(errorMessage(error))
      setStatus('error')
    })
  }, [refresh])

  useEffect(() => {
    // State is only set once the request returns.
    // oxlint-disable-next-line react/set-state-in-effect
    fetchFirst()
  }, [fetchFirst])

  /** Try again after the first load failed. */
  const load = useCallback(() => {
    setStatus('loading')
    fetchFirst()
  }, [fetchFirst])

  const applyServerTask = useCallback(
    (updated: Task) => {
      const before = latest.current.find((task) => task.id === updated.id)
      if (!before) return
      commit((current) => current.map((task) => (task.id === updated.id ? updated : task)))
      if (before.completed || !updated.completed) return

      setFinishing((current) => new Set(current).add(updated.id))
      window.setTimeout(() => {
        setFinishing((current) => {
          const next = new Set(current)
          next.delete(updated.id)
          return next
        })
      }, FINISH_HOLD_MS)
      finishedHandler.current(updated, latest.current.every((task) => task.completed))
    },
    [commit],
  )

  // Requests for one task run one after another, so their replies cannot arrive out of order.
  const enqueue = useCallback(<T,>(taskId: string, job: () => Promise<T>): Promise<T> => {
    const previous = queues.current.get(taskId) ?? Promise.resolve()
    const next = previous.catch(() => undefined).then(job)
    queues.current.set(taskId, next)
    return next
  }, [])

  const mutate = useCallback(
    (taskId: string, send: () => Promise<Task>) =>
      enqueue(taskId, async () => {
        try {
          applyServerTask(await send())
        } catch (error) {
          // The task changed somewhere else, so what is on screen is stale.
          if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
            await refresh().catch(() => undefined)
          }
          throw error
        }
      }),
    [applyServerTask, enqueue, refresh],
  )

  /** Tick or untick straight away on screen, and roll back if the save fails. */
  const toggleSubtask = useCallback(
    async (taskId: string, subtaskId: string, completed: boolean) => {
      const seq = ++counter.current
      setOverrides((current) => ({ ...current, [subtaskId]: { completed, seq } }))
      try {
        await mutate(taskId, () => api.setSubtaskCompleted(taskId, subtaskId, completed))
      } finally {
        setOverrides((current) => {
          if (current[subtaskId]?.seq !== seq) return current
          const next = { ...current }
          delete next[subtaskId]
          return next
        })
      }
    },
    [mutate],
  )

  /** The last open subtask. Nothing changes on screen until the server has saved it. */
  const completeFinalSubtask = useCallback(
    (taskId: string, subtaskId: string) =>
      mutate(taskId, () => api.setSubtaskCompleted(taskId, subtaskId, true)),
    [mutate],
  )

  const completeTask = useCallback(
    (taskId: string) => mutate(taskId, () => api.completeTask(taskId)),
    [mutate],
  )

  const deleteTask = useCallback(
    (taskId: string) =>
      enqueue(taskId, async () => {
        try {
          await api.deleteTask(taskId)
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) throw error
        }
        commit((current) => current.filter((task) => task.id !== taskId))
      }),
    [commit, enqueue],
  )

  const saveDraft = useCallback(
    async (key: number, title: string): Promise<Task | null> => {
      try {
        const task = await api.createTask(title)
        commit((current) => [...current, task])
        setDrafts((current) => current.filter((draft) => draft.key !== key))
        return task
      } catch (error) {
        const message = errorMessage(error)
        setDrafts((current) =>
          current.map((draft) => (draft.key === key ? { ...draft, error: message } : draft)),
        )
        return null
      }
    },
    [commit],
  )

  const addTask = useCallback(
    (title: string) => {
      const key = ++counter.current
      setDrafts((current) => [...current, { key, title, error: null }])
      return saveDraft(key, title)
    },
    [saveDraft],
  )

  const retryDraft = useCallback(
    (draft: DraftTask) => {
      setDrafts((current) =>
        current.map((item) => (item.key === draft.key ? { ...item, error: null } : item)),
      )
      return saveDraft(draft.key, draft.title)
    },
    [saveDraft],
  )

  const discardDraft = useCallback(
    (key: number) => setDrafts((current) => current.filter((draft) => draft.key !== key)),
    [],
  )

  const visibleTasks = useMemo(
    () =>
      tasks.map((task) =>
        task.subtasks.some((item) => item.id in overrides)
          ? {
              ...task,
              subtasks: task.subtasks.map((item) =>
                item.id in overrides ? { ...item, completed: overrides[item.id].completed } : item,
              ),
            }
          : task,
      ),
    [tasks, overrides],
  )

  return {
    tasks: visibleTasks,
    status,
    loadError,
    drafts,
    finishing,
    load,
    refresh,
    addTask,
    retryDraft,
    discardDraft,
    toggleSubtask,
    completeFinalSubtask,
    completeTask,
    deleteTask,
  }
}

export type TaskStore = ReturnType<typeof useTasks>
