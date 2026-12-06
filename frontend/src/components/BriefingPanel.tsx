import { AnimatePresence, motion } from 'motion/react'
import { Sun } from 'lucide-react'
import type { Briefing } from '../api'
import { BriefingArt } from './BriefingArt'

interface Props {
  briefing: Briefing | null
  loading: boolean
  error: string
  onRetry: () => void
}

export function BriefingPanel({ briefing, loading, error, onRetry }: Props) {
  return (
    <section
      className="brief-surface relative isolate min-h-[184px] overflow-hidden px-5 py-5 sm:px-7 sm:py-[22px]"
      aria-labelledby="briefing-heading"
      aria-busy={loading}
    >
      <BriefingArt />

      {/* A thin moving line while reloading, so the old briefing can stay readable. */}
      {loading && briefing && (
        <div className="absolute inset-x-0 top-0 h-px overflow-hidden" aria-hidden="true">
          <div className="h-full w-2/5 animate-sweep bg-linear-to-r from-transparent via-mint to-transparent" />
        </div>
      )}

      <h2
        id="briefing-heading"
        className="flex items-center gap-2 text-xs font-medium text-[#b9d3c6]"
      >
        <Sun className="size-3.5" strokeWidth={1.7} aria-hidden="true" />
        Morning briefing
      </h2>

      <AnimatePresence mode="wait" initial={false}>
        {briefing ? (
          <motion.div
            key={`${briefing.date}-${briefing.quote}-${briefing.message}`}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: loading ? 0.6 : 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22 }}
          >
            <p className="mt-3 max-w-[40ch] text-[22px] leading-[1.32] font-light tracking-[-0.025em] text-balance sm:text-[27px] md:max-w-[min(40ch,76%)]">
              {briefing.quote}
            </p>
            <dl className="mt-5 grid max-w-[700px] gap-4 sm:grid-cols-2 sm:gap-0 md:max-w-[min(700px,76%)]">
              <div className="sm:pr-6">
                <dt className="text-xs font-medium text-ink">Focus for today</dt>
                <dd className="mt-1 text-[12.5px] leading-relaxed text-[#b0b9b5]">
                  {briefing.focus_tip}
                </dd>
              </div>
              <div className="sm:border-l sm:border-[#3c4642] sm:pl-6">
                <dt className="text-xs font-medium text-ink">A little encouragement</dt>
                <dd className="mt-1 text-[12.5px] leading-relaxed text-[#b0b9b5]">
                  {briefing.message}
                </dd>
              </div>
            </dl>
          </motion.div>
        ) : error ? (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="alert">
            <p className="mt-4 text-[19px] font-light tracking-[-0.015em]">
              Today's briefing didn't load
            </p>
            <p className="mt-1 max-w-md text-[13px] text-[#b0b9b5]">{error}</p>
            <button type="button" className="btn mt-4" onClick={onRetry}>
              Try again
            </button>
          </motion.div>
        ) : (
          <motion.div key="loading" exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <p className="sr-only" role="status">
              Preparing today's briefing
            </p>
            <div aria-hidden="true">
              <div className="skeleton mt-5 h-5 w-4/5 max-w-[470px]" />
              <div className="skeleton mt-2.5 h-5 w-3/5 max-w-[320px]" />
              <div className="mt-7 grid max-w-[620px] gap-6 sm:grid-cols-2">
                {[0, 1].map((column) => (
                  <div key={column} className="space-y-2.5">
                    <div className="skeleton h-2.5 w-24" />
                    <div className="skeleton h-2.5 w-full" />
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
