import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Trash2 } from 'lucide-react'
import type { Task } from '../api'
import { clockTime } from '../lib/date'
import { Tick } from './CompletionRing'

interface Props {
  tasks: Task[]
  open: boolean
  onToggle: () => void
  onDelete: (task: Task) => void
}

export function CompletedSection({ tasks, open, onToggle, onDelete }: Props) {
  return (
    <div className="mt-3 border-t border-line pt-2">
      <button
        type="button"
        className="flex min-h-9 w-full items-center gap-2 rounded-md px-2.5 text-[13px] text-secondary transition-colors hover:bg-white/[0.035]"
        aria-expanded={open}
        aria-controls="completed-today"
        onClick={onToggle}
      >
        <ChevronRight
          className={`size-4 text-muted transition-transform duration-250 ease-soft ${open ? 'rotate-90' : ''}`}
          aria-hidden="true"
        />
        Completed today
        <motion.span
          key={tasks.length}
          className="ml-auto font-mono text-[11.5px] text-muted tabular-nums"
          initial={{ color: '#a3e4c3', scale: 1.25 }}
          animate={{ color: '#99a09f', scale: 1 }}
          transition={{ duration: 0.45 }}
        >
          {tasks.length}
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="completed-today"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            {tasks.length === 0 ? (
              <p className="px-2.5 py-3 pl-[42px] text-[13px] text-muted">
                Tasks you finish today will appear here.
              </p>
            ) : (
              <ul>
                <AnimatePresence initial={false}>
                  {tasks.map((task) => (
                    <motion.li
                      key={task.id}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      className="group flex min-h-10 items-center gap-3 overflow-hidden border-b border-line px-2.5 last:border-b-0"
                    >
                      <span
                        data-checked="true"
                        className="grid size-[18px] flex-none place-items-center rounded-full bg-mint-deep text-mint"
                        aria-hidden="true"
                      >
                        <Tick size={12} strokeWidth={2.8} />
                      </span>
                      <span className="min-w-0 flex-1 py-2 text-[13px] break-words text-muted line-through decoration-muted/50">
                        {task.title}
                      </span>
                      {task.completed_at && (
                        <time
                          dateTime={task.completed_at}
                          className="font-mono text-[11px] text-muted tabular-nums"
                        >
                          {clockTime(task.completed_at)}
                        </time>
                      )}
                      <button
                        type="button"
                        className="btn btn-quiet opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                        onClick={() => onDelete(task)}
                        aria-label={`Delete completed task: ${task.title}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
