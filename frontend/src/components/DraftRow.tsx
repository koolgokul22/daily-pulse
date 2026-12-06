import { motion } from 'motion/react'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import type { DraftTask } from '../hooks/useTasks'

interface Props {
  draft: DraftTask
  onRetry: () => void
  onDiscard: () => void
}

/** A task on its way to the server. The title never disappears until it is saved. */
export function DraftRow({ draft, onRetry, onDiscard }: Props) {
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.22 }}
      className="flex gap-3 overflow-hidden border-b border-line px-2.5 py-3.5 last:border-b-0"
      aria-busy={!draft.error}
    >
      <span className="grid size-[22px] flex-none place-items-center">
        {draft.error ? (
          <CircleAlert className="size-[18px] text-danger" aria-hidden="true" />
        ) : (
          <LoaderCircle className="size-[18px] animate-spin text-mint" aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-[450] break-words">{draft.title}</p>
        {draft.error ? (
          <>
            <p className="mt-0.5 text-xs text-danger" role="alert">
              Not saved. {draft.error}
            </p>
            <div className="mt-2.5 flex gap-2">
              <button type="button" className="btn" onClick={onRetry}>
                Try again
              </button>
              <button type="button" className="btn btn-quiet" onClick={onDiscard}>
                Discard
              </button>
            </div>
          </>
        ) : (
          <div role="status">
            <p className="mt-0.5 text-xs text-muted">Breaking it into steps…</p>
            <div className="mt-2.5 space-y-2" aria-hidden="true">
              <div className="skeleton h-2 w-3/5" />
              <div className="skeleton h-2 w-2/5" />
            </div>
          </div>
        )}
      </div>
    </motion.li>
  )
}
