import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { LoaderCircle } from 'lucide-react'
import { errorMessage } from '../api'

export interface Confirmation {
  title: string
  description: ReactNode
  confirmLabel: string
  busyLabel: string
  tone?: 'danger'
  /** Throw to keep the dialog open and show the error. */
  onConfirm: () => Promise<void>
}

interface Props {
  confirmation: Confirmation | null
  onClose: () => void
  /** Where focus goes if the control that opened the dialog has gone. */
  fallbackFocus: () => void
}

export function ConfirmDialog({ confirmation, onClose, fallbackFocus }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Kept so the content stays on screen while the dialog animates out.
  const [shown, setShown] = useState(confirmation)
  const opener = useRef<HTMLElement | null>(null)

  if (confirmation && confirmation !== shown) {
    setShown(confirmation)
    setBusy(false)
    setError('')
  }

  useEffect(() => {
    if (confirmation) opener.current = document.activeElement as HTMLElement | null
  }, [confirmation])

  const confirm = async () => {
    if (!shown) return
    setBusy(true)
    setError('')
    try {
      await shown.onConfirm()
      onClose()
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }

  return (
    <AlertDialog.Root
      open={confirmation !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="overlay" />
        <AlertDialog.Content
          className="dialog top-[28vh] max-w-[420px] p-5"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const target = opener.current
            const usable =
              target?.isConnected && target !== document.body && !target.matches(':disabled')
            if (usable) target.focus()
            else fallbackFocus()
          }}
        >
          <AlertDialog.Title className="text-[17px] font-medium tracking-[-0.02em]">
            {shown?.title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-[13.5px] leading-relaxed break-words text-secondary">
            {shown?.description}
          </AlertDialog.Description>
          {error && (
            <p className="mt-3 text-[13px] text-danger" role="alert">
              Nothing changed. {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel className="btn" disabled={busy}>
              Cancel
            </AlertDialog.Cancel>
            {/* A plain button, so the dialog stays open until the save has succeeded. */}
            <button
              type="button"
              className={`btn ${shown?.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
              onClick={confirm}
              disabled={busy}
            >
              {busy && <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />}
              {busy ? shown?.busyLabel : shown?.confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
