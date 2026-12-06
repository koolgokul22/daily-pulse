import { useEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react'
import type { Task } from '../api'
import type { LoadStatus } from '../hooks/useTasks'
import { doneCount, plural } from '../lib/tasks'

const MAX_SEGMENTS = 20

function useCountTo(target: number) {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(target)
  const from = useRef(target)

  useEffect(() => {
    if (reduced) return
    const controls = animate(from.current, target, {
      duration: 0.4,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (latest) => {
        from.current = latest
        setValue(Math.round(latest))
      },
    })
    return () => controls.stop()
  }, [target, reduced])

  return reduced ? target : value
}

interface Props {
  completedToday: Task[]
  openTasks: Task[]
  status: LoadStatus
}

export function ProgressPanel({ completedToday, openTasks, status }: Props) {
  const ready = status === 'ready'
  const done = completedToday.length
  const total = done + openTasks.length
  const percent = total ? Math.round((done / total) * 100) : 0
  const shown = useCountTo(percent)

  // One segment per task. Open ones fill faintly as their steps are ticked, without counting yet.
  const segments = [
    ...completedToday.map((task) => ({ id: task.id, fill: 1, complete: true })),
    ...openTasks.map((task) => ({
      id: task.id,
      fill: task.subtasks.length ? doneCount(task) / task.subtasks.length : 0,
      complete: false,
    })),
  ]

  let summary = status === 'error' ? 'Waiting for your tasks' : 'Loading…'
  if (ready) {
    summary = total ? `${done} of ${plural(total, 'task')} complete` : 'No tasks yet today'
  }

  return (
    <section className="panel px-4 pt-3.5 pb-4" aria-labelledby="progress-heading">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="progress-heading" className="text-[15px] font-medium tracking-[-0.015em]">
            Daily progress
          </h2>
          <p className="mt-0.5 text-xs text-muted">{summary}</p>
        </div>
        <p className="text-[38px] leading-none font-light tracking-[-0.05em] tabular-nums">
          {ready ? shown : 0}
          <span className="ml-0.5 text-lg text-muted">%</span>
        </p>
      </div>

      <div
        className="mt-3.5 flex h-1.5 gap-[3px]"
        role="progressbar"
        aria-label="Tasks completed today"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={summary}
      >
        {total === 0 || total > MAX_SEGMENTS ? (
          <div className="flex-1 overflow-hidden rounded-full bg-[#34383a]">
            <motion.div
              className="h-full rounded-full bg-mint"
              initial={false}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
            />
          </div>
        ) : (
          segments.map((segment) => (
            <div key={segment.id} className="flex-1 overflow-hidden rounded-full bg-[#34383a]">
              <motion.div
                className={`h-full rounded-full ${segment.complete ? 'bg-mint' : 'bg-[#58786a]'}`}
                initial={false}
                animate={{ width: `${segment.fill * 100}%` }}
                transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </div>
          ))
        )}
      </div>
    </section>
  )
}
