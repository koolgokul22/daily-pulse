import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy, LoaderCircle, SquareTerminal, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import type { GeneratedText } from '../hooks/useGeneratedText'

export const MIN_TASKS_FOR_INSIGHTS = 3

interface Props {
  standupReady: boolean
  insightsReady: boolean
  tasksToday: number
  standup: GeneratedText
  insights: GeneratedText
  copied: boolean
  onStandup: () => void
  onCopy: () => void
  onInsights: () => void
}

function Section({
  id,
  icon,
  title,
  description,
  children,
}: {
  id: string
  icon: ReactNode
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <motion.section
      id={id}
      aria-labelledby={`${id}-heading`}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
      className="scroll-mt-20 overflow-hidden border-t border-line"
    >
      <div className="px-4 py-4">
        <h3
          id={`${id}-heading`}
          className="flex items-center gap-2 text-sm font-medium tracking-[-0.01em]"
        >
          <span className="text-secondary" aria-hidden="true">
            {icon}
          </span>
          {title}
        </h3>
        <p className="mt-0.5 mb-3 text-xs text-muted">{description}</p>
        {children}
      </div>
    </motion.section>
  )
}

function Lines() {
  return (
    <div className="space-y-2.5 py-1" aria-hidden="true">
      {['w-1/3', 'w-11/12', 'w-4/5', 'w-1/4', 'w-3/4'].map((width) => (
        <div key={width} className={`skeleton h-2 ${width}`} />
      ))}
    </div>
  )
}

function Problem({ message }: { message: string }) {
  return message ? (
    <p className="mb-2.5 text-xs text-danger" role="alert">
      {message}
    </p>
  ) : null
}

function Stale({ show }: { show: boolean }) {
  return show ? (
    <p className="mb-2.5 text-xs text-muted">
      Your tasks have changed since this was written. Generate it again to update it.
    </p>
  ) : null
}

export function ReviewPanel({
  standupReady,
  insightsReady,
  tasksToday,
  standup,
  insights,
  copied,
  onStandup,
  onCopy,
  onInsights,
}: Props) {
  return (
    <div className="panel overflow-hidden">
      <h2 className="px-4 py-3 text-[15px] font-medium tracking-[-0.015em]">Daily review</h2>

      <AnimatePresence initial={false}>
        {standupReady && (
          <Section
            key="standup"
            id="standup"
            icon={<SquareTerminal className="size-4" strokeWidth={1.7} />}
            title="Standup"
            description="An update you can share with your team."
          >
            <Problem message={standup.error} />
            <Stale show={standup.stale && !standup.loading} />
            {(standup.loading || standup.text !== null) && (
              <div className="well mb-2.5 max-h-80 overflow-auto p-3" tabIndex={0} aria-live="polite">
                {standup.loading ? (
                  <Lines />
                ) : (
                  <motion.pre
                    key={standup.text}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="font-mono text-[12.5px] leading-[1.7] break-words whitespace-pre-wrap text-secondary"
                  >
                    {standup.text}
                  </motion.pre>
                )}
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn flex-1" onClick={onStandup} disabled={standup.loading}>
                {standup.loading && (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                {standup.loading ? 'Generating…' : 'Generate standup'}
              </button>
              {standup.text !== null && (
                <button type="button" className="btn" onClick={onCopy} disabled={standup.loading}>
                  {copied ? (
                    <Check className="size-3.5 text-mint" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
          </Section>
        )}

        {insightsReady && (
          <Section
            key="insights"
            id="insights"
            icon={<TrendingUp className="size-4" strokeWidth={1.7} />}
            title="Daily insights"
            description="What today's tasks say about how you're working."
          >
            <Problem message={insights.error} />
            <Stale show={insights.stale && !insights.loading} />
            <div aria-live="polite">
              {insights.loading ? (
                <div className="mb-3">
                  <Lines />
                </div>
              ) : (
                insights.text !== null && (
                  <motion.p
                    key={insights.text}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mb-3 text-[13px] leading-[1.65] break-words whitespace-pre-line text-secondary"
                  >
                    {insights.text}
                  </motion.p>
                )
              )}
            </div>
            <button type="button" className="btn w-full" onClick={onInsights} disabled={insights.loading}>
              {insights.loading && (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {insights.loading ? 'Reading your day…' : 'Get insights'}
            </button>
          </Section>
        )}
      </AnimatePresence>

      {(!standupReady || !insightsReady) && (
        <ul className="space-y-1.5 border-t border-line px-4 py-3.5 text-xs text-muted">
          {!standupReady && <li>Standup unlocks when you complete a task today.</li>}
          {!insightsReady && (
            <li>
              Insights unlock at {MIN_TASKS_FOR_INSIGHTS} tasks today. You have {tasksToday}.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
