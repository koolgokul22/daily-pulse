import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Trash2 } from 'lucide-react'
import type { Subtask, Task } from '../api'
import { doneCount, openCount, plural } from '../lib/tasks'
import { CompletionRing, Tick } from './CompletionRing'

interface Props {
  task: Task
  expanded: boolean
  busy: boolean
  /** Raised each time the ring is clicked while subtasks are still open. */
  nudge: number
  onToggleExpanded: () => void
  onRing: () => void
  onSubtask: (subtask: Subtask) => void
  onDelete: () => void
}

const EASE = [0.2, 0.8, 0.2, 1] as const

export function TaskRow({
  task,
  expanded,
  busy,
  nudge,
  onToggleExpanded,
  onRing,
  onSubtask,
  onDelete,
}: Props) {
  const total = task.subtasks.length
  const done = doneCount(task)
  const open = openCount(task)
  // With no open steps, the ring completes the task itself.
  const direct = open === 0
  const detailId = `task-detail-${task.id}`

  const ringLabel = direct
    ? `Complete task: ${task.title}`
    : `${task.title}: ${done} of ${total} steps done. Show what is left`

  let hint = 'No steps. Use the circle to complete this task.'
  if (total > 0 && open === 0) hint = 'All steps done.'
  else if (open === 1) hint = '1 step left. Ticking it completes the task.'
  else if (open > 1) hint = `${plural(open, 'step')} left to complete this task.`

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.3, ease: EASE } }}
      transition={{ duration: 0.25, ease: EASE }}
      className="overflow-hidden border-b border-line last:border-b-0"
    >
      <div className="flex min-h-13 items-center gap-3 rounded-md px-2.5 transition-colors hover:bg-white/[0.022]">
        <CompletionRing
          taskId={task.id}
          checked={task.completed}
          progress={total ? done / total : 0}
          direct={direct}
          busy={busy}
          label={ringLabel}
          onClick={onRing}
        />
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-md py-2.5 text-left"
          aria-expanded={expanded}
          aria-controls={detailId}
          onClick={onToggleExpanded}
        >
          <span
            className={`min-w-0 flex-1 text-[14px] font-[450] tracking-[-0.01em] break-words transition-colors ${
              task.completed ? 'text-muted line-through' : 'text-ink'
            }`}
          >
            {task.title}
          </span>
          {total > 0 && (
            <span className="font-mono text-[11.5px] text-muted tabular-nums">
              <span aria-hidden="true">
                {done}/{total}
              </span>
              <span className="sr-only">
                {done} of {total} steps done
              </span>
            </span>
          )}
          <ChevronRight
            className={`size-4 flex-none text-muted transition-transform duration-250 ease-soft ${expanded ? 'rotate-90' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={detailId}
            key="detail"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="pr-2.5 pb-2.5 pl-[19px]">
              {total > 0 && (
                // The left rule ties the steps to the ring above them.
                <ul className="ml-px border-l border-line-strong/70 pl-3">
                  {task.subtasks.map((subtask) => (
                    <li key={subtask.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={subtask.completed}
                        data-checked={subtask.completed}
                        disabled={task.completed}
                        onClick={() => onSubtask(subtask)}
                        className="group flex min-h-8 w-full items-center gap-2.5 rounded-md px-2 py-1 text-left transition-colors enabled:hover:bg-white/[0.035] max-sm:min-h-10"
                      >
                        <span className="step">
                          <Tick size={11} strokeWidth={3.2} />
                        </span>
                        <span
                          className={`min-w-0 text-[13px] break-words transition-colors ${
                            subtask.completed
                              ? 'text-muted line-through decoration-muted/50'
                              : 'text-secondary group-hover:text-ink'
                          }`}
                        >
                          {subtask.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center justify-between gap-3 pt-1.5 pl-[23px]">
                <motion.p
                  key={nudge}
                  className="text-xs text-muted"
                  initial={nudge ? { color: '#a3e4c3', x: -4 } : false}
                  animate={{ color: '#99a09f', x: 0 }}
                  transition={{ color: { delay: 0.9, duration: 0.6 }, x: { duration: 0.3 } }}
                  role={nudge ? 'status' : undefined}
                >
                  {hint}
                </motion.p>
                <button
                  type="button"
                  className="btn btn-quiet flex-none"
                  onClick={onDelete}
                  aria-label={`Delete task: ${task.title}`}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}
