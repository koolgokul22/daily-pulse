import { useCallback, useState } from 'react'
import { errorMessage } from '../api'

interface Result {
  text: string
  revision: string
}

/** Text the AI writes on request (standup and insights), plus the task state it was written from. */
export function useGeneratedText(fetchText: () => Promise<string>, revision: string) {
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const generate = useCallback(async (): Promise<boolean> => {
    setLoading(true)
    setError('')
    try {
      const text = await fetchText()
      setResult({ text, revision })
      return true
    } catch (failure) {
      setError(errorMessage(failure))
      return false
    } finally {
      setLoading(false)
    }
  }, [fetchText, revision])

  return {
    text: result?.text ?? null,
    stale: result !== null && result.revision !== revision,
    error,
    loading,
    generate,
  }
}

export type GeneratedText = ReturnType<typeof useGeneratedText>
