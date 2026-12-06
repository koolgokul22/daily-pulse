import { motion } from 'motion/react'
import { LoaderCircle } from 'lucide-react'

export function Tick({ size, strokeWidth = 2.4 }: { size: number; strokeWidth?: number }) {
  return (
    <svg
      className="tick"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5.5 12.5 4.2 4.2L18.5 7.8" />
    </svg>
  )
}

interface Props {
  taskId: string
  checked: boolean
  /** 0 to 1: the share of subtasks done. */
  progress: number
  /** True when clicking completes the task, which is only possible without subtasks. */
  direct: boolean
  busy: boolean
  label: string
  onClick: () => void
}

/** The parent task control. Its outline fills as subtasks are ticked. */
export function CompletionRing({ taskId, checked, progress, direct, busy, label, onClick }: Props) {
  return (
    <button
      type="button"
      className="task-ring flex-none"
      data-ring={taskId}
      data-checked={checked}
      data-direct={direct}
      aria-label={label}
      disabled={busy || checked}
      onClick={onClick}
    >
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 22 22" aria-hidden="true">
        <circle cx="11" cy="11" r="10.25" fill="none" stroke="#646b6e" strokeWidth="1.4" />
        <motion.circle
          cx="11"
          cy="11"
          r="10.25"
          fill="none"
          stroke="var(--color-mint)"
          strokeWidth="1.5"
          strokeLinecap="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : progress, opacity: checked || progress > 0 ? 1 : 0 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </svg>
      {busy ? (
        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <Tick size={14} />
      )}
    </button>
  )
}
