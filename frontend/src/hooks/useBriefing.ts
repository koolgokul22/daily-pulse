import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage, type Briefing } from '../api'

export type RefreshResult =
  | { kind: 'updated' }
  | { kind: 'unchanged' }
  | { kind: 'failed'; message: string }

const same = (a: Briefing, b: Briefing) =>
  a.date === b.date && a.quote === b.quote && a.focus_tip === b.focus_tip && a.message === b.message

/** Loads on start and again when the day changes. The old briefing stays visible while reloading. */
export function useBriefing(day: string) {
  const [briefing, setBriefing] = useState<Briefing | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const current = useRef<Briefing | null>(null)
  const latestRequest = useRef(0)

  const fetchBriefing = useCallback(async (): Promise<RefreshResult> => {
    const requestId = ++latestRequest.current
    setLoading(true)
    setError('')
    try {
      const next = await api.getBriefing()
      if (requestId !== latestRequest.current) return { kind: 'unchanged' }
      const unchanged = current.current !== null && same(current.current, next)
      current.current = next
      setBriefing(next)
      setLoading(false)
      return { kind: unchanged ? 'unchanged' : 'updated' }
    } catch (failure) {
      if (requestId !== latestRequest.current) return { kind: 'unchanged' }
      const message = errorMessage(failure)
      setError(message)
      setLoading(false)
      return { kind: 'failed', message }
    }
  }, [])

  useEffect(() => {
    // Starting a request is the point of this effect, so its immediate loading state is intended.
    // oxlint-disable-next-line react/set-state-in-effect
    void fetchBriefing()
  }, [day, fetchBriefing])

  return { briefing, error, loading, refresh: fetchBriefing }
}
