import { useCallback, useRef, useState } from 'react'

export type ToastTone = 'success' | 'info' | 'error'

export interface Toast {
  id: number
  tone: ToastTone
  message: string
}

const LIFETIME_MS: Record<ToastTone, number> = { success: 2600, info: 3600, error: 6000 }

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback(
    (id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)),
    [],
  )

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = ++nextId.current
      setToasts((current) => [...current.slice(-2), { id, tone, message }])
      window.setTimeout(() => dismiss(id), LIFETIME_MS[tone])
    },
    [dismiss],
  )

  return { toasts, notify, dismiss }
}

export type Notify = ReturnType<typeof useToasts>['notify']
