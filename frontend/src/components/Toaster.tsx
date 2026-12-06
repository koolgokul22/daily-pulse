import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import type { Toast } from '../hooks/useToasts'

const ICONS = {
  success: <CircleCheck className="size-4 flex-none text-mint" aria-hidden="true" />,
  info: <Info className="size-4 flex-none text-secondary" aria-hidden="true" />,
  error: <CircleAlert className="size-4 flex-none text-danger" aria-hidden="true" />,
}

export function Toaster({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-3 bottom-3 z-[70] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-lg border border-[#464d4b] bg-[#272b2c] py-2.5 pr-2 pl-3.5 text-[13px] shadow-[0_12px_36px_#00000080] sm:w-auto"
          >
            {ICONS[toast.tone]}
            <span className="min-w-0 flex-1">{toast.message}</span>
            <button
              type="button"
              className="rounded p-1 text-muted transition-colors hover:text-ink"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
