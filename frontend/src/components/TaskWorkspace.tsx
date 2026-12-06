import { useRef, useState, type RefObject } from 'react'
import { AnimatePresence } from 'motion/react'
import { errorMessage, type Subtask, type Task } from '../api'
import type { TaskStore } from '../hooks/useTasks'
import type { Notify } from '../hooks/useToasts'
import { openCount } from '../lib/tasks'
import { CompletedSection } from './CompletedSection'
import { ConfirmDialog, type Confirmation } from './ConfirmDialog'
import { DraftRow } from './DraftRow'
import { TaskComposer } from './TaskComposer'
import { TaskRow } from './TaskRow'

interface Props {
  store: TaskStore
  /** Open tasks, plus any that finished a moment ago. */
  activeTasks: Task[]
  completedToday: Task[]
  completedOpen: boolean
  onToggleCompleted: () => void
  inputRef: RefObject<HTMLInputElement | null>
  notify: Notify
}

export function TaskWorkspace({
  store,
  activeTasks,
  completedToday,
  completedOpen,
  onToggleCompleted,
  inputRef,
  notify,
}: Props) {
  const [expanded, setExpanded] = useState<ReadonlySet<string> | null>(null)
  const [nudges, setNudges] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const openTasks = activeTasks.filter((task) => !task.completed).length
  const firstId = activeTasks[0]?.id

  // Once the tasks arrive, open the first one so its steps are visible.
  if (store.status === 'ready' && expanded === null) {
    setExpanded(new Set(firstId ? [firstId] : []))
  }

  const isExpanded = (id: string) => expanded?.has(id) ?? false

  const setOpen = (id: string, open: boolean) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })

  const add = async (title: string) => {
    const task = await store.addTask(title)
    if (!task) return
    setOpen(task.id, true)
    if (task.subtasks.length === 0) {
      notify("Task saved without steps. The AI couldn't break it down.", 'info')
    }
  }

  const retry = async (draft: TaskStore['drafts'][number]) => {
    const task = await store.retryDraft(draft)
    if (task) setOpen(task.id, true)
  }

  const completeDirectly = async (task: Task) => {
    setBusy((current) => new Set(current).add(task.id))
    try {
      await store.completeTask(task.id)
    } catch (error) {
      notify(`Task not completed. ${errorMessage(error)}`, 'error')
    } finally {
      setBusy((current) => {
        const next = new Set(current)
        next.delete(task.id)
        return next
      })
    }
  }

  const handleRing = (task: Task) => {
    if (openCount(task) === 0) {
      void completeDirectly(task)
      return
    }
    setOpen(task.id, true)
    setNudges((current) => ({ ...current, [task.id]: (current[task.id] ?? 0) + 1 }))
  }

  const handleSubtask = (task: Task, subtask: Subtask) => {
    const isLastOpen = !subtask.completed && openCount(task) === 1
    if (!isLastOpen) {
      store.toggleSubtask(task.id, subtask.id, !subtask.completed).catch((error: unknown) => {
        notify(`Step not saved. ${errorMessage(error)}`, 'error')
      })
      return
    }
    setConfirmation({
      title: 'Complete this task?',
      description: (
        <>
          This is the last open step of <span className="text-ink">“{task.title}”</span>. Ticking it
          also completes the task. You won't be able to change its steps afterwards.
        </>
      ),
      confirmLabel: 'Complete task',
      busyLabel: 'Completing…',
      onConfirm: () => store.completeFinalSubtask(task.id, subtask.id),
    })
  }

  const askDelete = (task: Task) =>
    setConfirmation({
      title: 'Delete this task?',
      description: (
        <>
          <span className="text-ink">“{task.title}”</span> and its steps will be removed. You can't
          undo this.
        </>
      ),
      confirmLabel: 'Delete task',
      busyLabel: 'Deleting…',
      tone: 'danger',
      onConfirm: async () => {
        await store.deleteTask(task.id)
        notify('Task deleted')
      },
    })

  const empty = activeTasks.length === 0 && store.drafts.length === 0

  return (
    <section className="panel min-w-0 self-start px-3 pb-3 sm:px-4" aria-labelledby="tasks-heading">
      <div className="flex min-h-14 items-center justify-between gap-3 px-1">
        <h2
          ref={headingRef}
          id="tasks-heading"
          tabIndex={-1}
          className="text-[18px] font-medium tracking-[-0.025em] focus-visible:outline-none"
        >
          Tasks
        </h2>
        {store.status === 'ready' && (
          <p className="text-xs text-muted tabular-nums">{openTasks} open</p>
        )}
      </div>

      <TaskComposer inputRef={inputRef} disabled={store.status !== 'ready'} onAdd={add} />

      <div className="mt-3">
        {store.status === 'loading' && (
          <div role="status">
            <span className="sr-only">Loading tasks</span>
            {[62, 44, 54].map((width) => (
              <div
                key={width}
                className="flex min-h-13 items-center gap-3 border-b border-line px-2.5 last:border-b-0"
                aria-hidden="true"
              >
                <div className="skeleton size-[22px] !rounded-full" />
                <div className="skeleton h-2.5" style={{ width: `${width}%` }} />
              </div>
            ))}
          </div>
        )}

        {store.status === 'error' && (
          <div className="px-4 py-9 text-center" role="alert">
            <p className="font-medium">Your tasks didn't load</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted">{store.loadError}</p>
            <button type="button" className="btn mt-4" onClick={store.load}>
              Try again
            </button>
          </div>
        )}

        {store.status === 'ready' && (
          <>
            <ul aria-label="Open tasks">
              <AnimatePresence initial={false}>
                {activeTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    expanded={isExpanded(task.id)}
                    busy={busy.has(task.id)}
                    nudge={nudges[task.id] ?? 0}
                    onToggleExpanded={() => setOpen(task.id, !isExpanded(task.id))}
                    onRing={() => handleRing(task)}
                    onSubtask={(subtask) => handleSubtask(task, subtask)}
                    onDelete={() => askDelete(task)}
                  />
                ))}
                {store.drafts.map((draft) => (
                  <DraftRow
                    key={`draft-${draft.key}`}
                    draft={draft}
                    onRetry={() => void retry(draft)}
                    onDiscard={() => store.discardDraft(draft.key)}
                  />
                ))}
              </AnimatePresence>
            </ul>
            {empty && (
              <div className="px-4 py-9 text-center">
                <p className="font-medium">
                  {completedToday.length > 0 ? 'Everything is done' : 'No tasks yet'}
                </p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] text-muted">
                  {completedToday.length > 0
                    ? 'Nothing left open. Add another task whenever you are ready.'
                    : 'Type a task above and DailyPulse will break it into steps.'}
                </p>
              </div>
            )}
            <CompletedSection
              tasks={completedToday}
              open={completedOpen}
              onToggle={onToggleCompleted}
              onDelete={askDelete}
            />
          </>
        )}
      </div>

      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
        // Not the text input: on a phone that would open the keyboard.
        fallbackFocus={() => headingRef.current?.focus({ preventScroll: true })}
      />
    </section>
  )
}
